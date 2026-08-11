package com.vitaclinic.ticket.web;

import com.vitaclinic.ticket.auth.AuthContext;
import com.vitaclinic.ticket.dto.ActivityItem;
import com.vitaclinic.ticket.dto.FollowupListItem;
import com.vitaclinic.ticket.dto.FollowupPageResult;
import com.vitaclinic.ticket.dto.SyncFollowupRequest;
import com.vitaclinic.ticket.dto.UpdateFollowupRequest;
import com.vitaclinic.ticket.model.ChatMessage;
import com.vitaclinic.ticket.model.FollowupRecord;
import com.vitaclinic.ticket.store.AuditStore;
import com.vitaclinic.ticket.store.FollowupStore;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/followups")
public class FollowupController {

  private static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");

  private final FollowupStore followupStore;
  private final AuditStore auditStore;
  private final AuthContext authContext;

  public FollowupController(
      FollowupStore followupStore, AuditStore auditStore, AuthContext authContext) {
    this.followupStore = followupStore;
    this.auditStore = auditStore;
    this.authContext = authContext;
  }

  @GetMapping
  public FollowupPageResult list(
      HttpServletRequest request,
      @RequestParam(defaultValue = "1") int page,
      @RequestParam(defaultValue = "10") int pageSize,
      @RequestParam(required = false) String from,
      @RequestParam(required = false) String to,
      @RequestParam(required = false) String keyword) {
    String userId = authContext.requireUserId(request);
    Instant fromInstant = parseStartOfDay(from);
    Instant toInstant = parseEndOfDay(to);
    FollowupStore.PageSlice slice =
        followupStore.queryByUser(
            userId,
            new FollowupStore.QueryFilter(fromInstant, toInstant, keyword),
            page,
            pageSize);
    List<FollowupListItem> items = slice.items().stream().map(FollowupListItem::from).toList();
    return new FollowupPageResult(items, slice.total(), slice.page(), slice.pageSize());
  }

  @GetMapping("/{id}")
  public FollowupRecord detail(@PathVariable String id, HttpServletRequest request) {
    String userId = authContext.requireUserId(request);
    return followupStore
        .findByIdForUser(id, userId)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "记录不存在或无权查看"));
  }

  @GetMapping("/{id}/activities")
  public List<ActivityItem> activities(@PathVariable String id, HttpServletRequest request) {
    String userId = authContext.requireUserId(request);
    followupStore
        .findByIdForUser(id, userId)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "记录不存在或无权查看"));
    return auditStore.listActivities(id).stream().map(ActivityItem::from).toList();
  }

  @PatchMapping("/{id}")
  public FollowupListItem update(
      @PathVariable String id,
      @RequestBody UpdateFollowupRequest body,
      HttpServletRequest request) {
    String userId = authContext.requireUserId(request);
    try {
      return followupStore
          .updateForUser(id, userId, body.getTitle(), body.getStatus())
          .map(FollowupListItem::from)
          .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "记录不存在或无权修改"));
    } catch (IllegalArgumentException ex) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage());
    }
  }

  @DeleteMapping("/{id}")
  public Map<String, Object> delete(@PathVariable String id, HttpServletRequest request) {
    String userId = authContext.requireUserId(request);
    boolean ok = followupStore.deleteForUser(id, userId);
    if (!ok) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "记录不存在或无权删除");
    }
    return Map.of("ok", true, "id", id);
  }

  /** 问诊页把当前会话问答同步到「我的随访」 */
  @PostMapping("/sync")
  public FollowupListItem sync(
      @Valid @RequestBody SyncFollowupRequest body, HttpServletRequest request) {
    String userId = authContext.requireUserId(request);

    List<ChatMessage> messages = new ArrayList<>();
    for (SyncFollowupRequest.SyncMessage m : body.getMessages()) {
      String role = m.getRole().trim();
      String content = m.getContent().trim();
      if (content.isEmpty() || "__generating__".equals(content)) {
        continue;
      }
      if (!"user".equals(role) && !"assistant".equals(role)) {
        continue;
      }
      String image = m.getImage();
      if (image != null) {
        image = image.trim();
        if (image.isEmpty()) {
          image = null;
        }
      }
      messages.add(new ChatMessage(role, content, image));
    }
    if (messages.isEmpty()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "没有可同步的问答内容");
    }

    String title = body.getTitle();
    if (title == null || title.isBlank() || "新问诊".equals(title.trim())) {
      title =
          messages.stream()
              .filter(m -> "user".equals(m.getRole()))
              .map(ChatMessage::getContent)
              .findFirst()
              .map(t -> t.length() > 28 ? t.substring(0, 28) + "…" : t)
              .orElse("问诊会话");
    }

    String summary = body.getSummary();
    if (summary == null || summary.isBlank()) {
      summary =
          messages.stream()
              .filter(m -> "assistant".equals(m.getRole()))
              .reduce((a, b) -> b)
              .map(ChatMessage::getContent)
              .map(t -> t.length() > 36 ? t.substring(0, 36) + "…" : t)
              .orElse("来自数字人问诊的实时同步记录");
    }

    String kind =
        body.getKind() == null || body.getKind().isBlank() ? "LLM_CHAT" : body.getKind().trim();

    FollowupRecord saved =
        followupStore.upsertFromChat(
            userId,
            new FollowupStore.SyncPayload(
                body.getSourceSessionId().trim(),
                title.trim(),
                kind,
                blankToNull(body.getHospital()),
                blankToNull(body.getDepartment()),
                summary.trim(),
                messages,
                blankToNull(body.getHospitalAddress()),
                blankToNull(body.getPhoneMain()),
                blankToNull(body.getPhoneAppoint()),
                blankToNull(body.getDoctorName()),
                blankToNull(body.getDoctorTitle()),
                blankToNull(body.getDoctorSpecialty()),
                blankToNull(body.getSourceUrl()),
                blankToNull(body.getImageUrl()),
                blankToNull(body.getStatus())));

    return FollowupListItem.from(saved);
  }

  private static Instant parseStartOfDay(String date) {
    if (date == null || date.isBlank()) {
      return null;
    }
    try {
      return LocalDate.parse(date.trim()).atStartOfDay(ZONE).toInstant();
    } catch (Exception ex) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "开始日期格式应为 YYYY-MM-DD");
    }
  }

  private static Instant parseEndOfDay(String date) {
    if (date == null || date.isBlank()) {
      return null;
    }
    try {
      return LocalDate.parse(date.trim()).plusDays(1).atStartOfDay(ZONE).minusNanos(1).toInstant();
    } catch (Exception ex) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "结束日期格式应为 YYYY-MM-DD");
    }
  }

  private static String blankToNull(String value) {
    if (value == null || value.isBlank()) {
      return null;
    }
    return value.trim();
  }
}
