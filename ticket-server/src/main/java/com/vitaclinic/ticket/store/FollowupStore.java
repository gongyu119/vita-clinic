package com.vitaclinic.ticket.store;

import com.vitaclinic.ticket.model.ChatMessage;
import com.vitaclinic.ticket.model.FollowupRecord;
import com.vitaclinic.ticket.persist.FollowupEntity;
import com.vitaclinic.ticket.persist.FollowupRepository;
import com.vitaclinic.ticket.persist.UserRepository;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** 随访记录：MySQL 持久化 */
@Component
public class FollowupStore {

  public static final String DEMO_USER_ID = "user-zhangsan";

  private final FollowupRepository followupRepository;
  private final AuditStore auditStore;
  private final UserRepository userRepository;

  public FollowupStore(
      FollowupRepository followupRepository, AuditStore auditStore, UserRepository userRepository) {
    this.followupRepository = followupRepository;
    this.auditStore = auditStore;
    this.userRepository = userRepository;
  }

  public record QueryFilter(Instant fromInclusive, Instant toInclusive, String keyword) {}

  public record PageSlice(List<FollowupRecord> items, long total, int page, int pageSize) {}

  public PageSlice queryByUser(String userId, QueryFilter filter, int page, int pageSize) {
    int safePage = Math.max(page, 1);
    int safeSize = Math.min(Math.max(pageSize, 1), 50);
    String keyword =
        filter.keyword() == null || filter.keyword().isBlank() ? "" : filter.keyword().trim();

    Page<FollowupEntity> result =
        followupRepository.search(
            userId,
            filter.fromInclusive(),
            filter.toInclusive(),
            keyword,
            PageRequest.of(safePage - 1, safeSize, Sort.by(Sort.Direction.DESC, "updatedAt")));

    List<FollowupRecord> items = result.getContent().stream().map(this::toRecord).toList();
    return new PageSlice(items, result.getTotalElements(), safePage, safeSize);
  }

  public Optional<FollowupRecord> findByIdForUser(String id, String userId) {
    return followupRepository.findByIdAndUserId(id, userId).map(this::toRecord);
  }

  @Transactional
  public boolean deleteForUser(String id, String userId) {
    Optional<FollowupEntity> existing = followupRepository.findByIdAndUserId(id, userId);
    if (existing.isEmpty()) {
      return false;
    }
    FollowupEntity entity = existing.get();
    String actorName = displayNameOf(userId);
    auditStore.recordDeleteNotice(id, userId, actorName, entity.getTitle());
    followupRepository.delete(entity);
    return true;
  }

  /** 按前端问诊 sessionId 创建或覆盖更新 */
  @Transactional
  public FollowupRecord upsertFromChat(String userId, SyncPayload payload) {
    Instant now = Instant.now();
    FollowupEntity existing =
        followupRepository
            .findByUserIdAndSourceSessionId(userId, payload.sourceSessionId())
            .orElse(null);

    if (existing == null) {
      existing = followupRepository.findByIdAndUserId(payload.sourceSessionId(), userId).orElse(null);
    }

    boolean isNew = existing == null;
    FollowupEntity entity = existing != null ? existing : new FollowupEntity();
    if (isNew) {
      entity.setId("LIVE-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
      entity.setUserId(userId);
      entity.setCreatedAt(now);
      entity.setStatus("FOLLOWING");
    }

    entity.setSourceSessionId(payload.sourceSessionId());
    entity.setTitle(payload.title());
    entity.setKind(payload.kind());
    entity.setHospital(payload.hospital());
    entity.setDepartment(payload.department());
    entity.setSummary(payload.summary());
    entity.setMessages(new ArrayList<>(payload.messages()));
    entity.setUpdatedAt(now);
    FollowupRecord saved = toRecord(followupRepository.save(entity));

    String actorName = displayNameOf(userId);
    String detail = isNew ? "问诊同步创建档案" : "问诊同步更新档案内容";
    auditStore.record(
        saved.getId(),
        userId,
        userId,
        actorName,
        "SYNCED",
        detail,
        "档案已同步：" + shortTitle(saved.getTitle()),
        actorName + " " + detail);

    return saved;
  }

  @Transactional
  public Optional<FollowupRecord> updateForUser(
      String id, String userId, String title, String status) {
    Optional<FollowupEntity> existing = followupRepository.findByIdAndUserId(id, userId);
    if (existing.isEmpty()) {
      return Optional.empty();
    }

    FollowupEntity entity = existing.get();
    String oldTitle = entity.getTitle();
    String oldStatus = entity.getStatus();

    boolean titleChanged = false;
    boolean statusChanged = false;

    if (title != null) {
      String nextTitle = title.trim();
      if (nextTitle.isEmpty()) {
        throw new IllegalArgumentException("标题不能为空");
      }
      if (!nextTitle.equals(oldTitle)) {
        entity.setTitle(nextTitle);
        titleChanged = true;
      }
    }

    if (status != null) {
      String nextStatus = status.trim().toUpperCase();
      if (!"FOLLOWING".equals(nextStatus) && !"DONE".equals(nextStatus)) {
        throw new IllegalArgumentException("状态只能是 FOLLOWING 或 DONE");
      }
      if (!nextStatus.equals(oldStatus)) {
        entity.setStatus(nextStatus);
        statusChanged = true;
      }
    }

    if (!titleChanged && !statusChanged) {
      return Optional.of(toRecord(entity));
    }

    entity.setUpdatedAt(Instant.now());
    FollowupRecord saved = toRecord(followupRepository.save(entity));

    List<String> parts = new ArrayList<>();
    if (titleChanged) {
      parts.add("标题改为：" + saved.getTitle());
    }
    if (statusChanged) {
      parts.add("状态：" + statusLabel(oldStatus) + " → " + statusLabel(saved.getStatus()));
    }
    String detail = String.join("；", parts);
    String actorName = displayNameOf(userId);
    auditStore.record(
        saved.getId(),
        userId,
        userId,
        actorName,
        "UPDATED",
        detail,
        "档案已更新：" + shortTitle(saved.getTitle()),
        actorName + " " + detail);

    return Optional.of(saved);
  }

  @Transactional
  public FollowupRecord saveNew(FollowupRecord record) {
    return toRecord(followupRepository.save(toEntity(record)));
  }

  public long countByUser(String userId) {
    return followupRepository.countByUserId(userId);
  }

  public record SyncPayload(
      String sourceSessionId,
      String title,
      String kind,
      String hospital,
      String department,
      String summary,
      List<ChatMessage> messages) {}

  private String displayNameOf(String userId) {
    return userRepository
        .findById(userId)
        .map(u -> u.getDisplayName())
        .filter(n -> n != null && !n.isBlank())
        .orElse("用户");
  }

  private static String statusLabel(String status) {
    if ("DONE".equals(status)) {
      return "已结束";
    }
    if ("FOLLOWING".equals(status)) {
      return "随访中";
    }
    return status == null ? "未知" : status;
  }

  private static String shortTitle(String title) {
    if (title == null || title.isBlank()) {
      return "未命名";
    }
    String t = title.trim();
    return t.length() > 20 ? t.substring(0, 20) + "…" : t;
  }

  private FollowupRecord toRecord(FollowupEntity entity) {
    FollowupRecord record = new FollowupRecord();
    record.setId(entity.getId());
    record.setUserId(entity.getUserId());
    record.setSourceSessionId(entity.getSourceSessionId());
    record.setTitle(entity.getTitle());
    record.setKind(entity.getKind());
    record.setHospital(entity.getHospital());
    record.setDepartment(entity.getDepartment());
    record.setSummary(entity.getSummary());
    record.setStatus(entity.getStatus());
    record.setCreatedAt(entity.getCreatedAt());
    record.setUpdatedAt(entity.getUpdatedAt());
    record.setMessages(entity.getMessages() == null ? List.of() : new ArrayList<>(entity.getMessages()));
    return record;
  }

  private FollowupEntity toEntity(FollowupRecord record) {
    FollowupEntity entity = new FollowupEntity();
    entity.setId(record.getId());
    entity.setUserId(record.getUserId());
    entity.setSourceSessionId(record.getSourceSessionId());
    entity.setTitle(record.getTitle());
    entity.setKind(record.getKind());
    entity.setHospital(record.getHospital());
    entity.setDepartment(record.getDepartment());
    entity.setSummary(record.getSummary());
    entity.setStatus(record.getStatus());
    entity.setCreatedAt(record.getCreatedAt());
    entity.setUpdatedAt(record.getUpdatedAt());
    entity.setMessages(
        record.getMessages() == null ? new ArrayList<>() : new ArrayList<>(record.getMessages()));
    return entity;
  }
}
