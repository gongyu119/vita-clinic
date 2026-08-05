package com.vitaclinic.ticket.web;

import com.vitaclinic.ticket.auth.AuthContext;
import com.vitaclinic.ticket.dto.NotificationItem;
import com.vitaclinic.ticket.store.AuditStore;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

  private final AuditStore auditStore;
  private final AuthContext authContext;

  public NotificationController(AuditStore auditStore, AuthContext authContext) {
    this.auditStore = auditStore;
    this.authContext = authContext;
  }

  @GetMapping
  public Map<String, Object> list(HttpServletRequest request) {
    String userId = authContext.requireUserId(request);
    List<NotificationItem> items =
        auditStore.listNotifications(userId).stream().map(NotificationItem::from).toList();
    long unread = auditStore.countUnread(userId);
    return Map.of("items", items, "unread", unread);
  }

  @PostMapping("/read-all")
  public Map<String, Object> readAll(HttpServletRequest request) {
    String userId = authContext.requireUserId(request);
    int updated = auditStore.markAllRead(userId);
    return Map.of("ok", true, "updated", updated);
  }
}
