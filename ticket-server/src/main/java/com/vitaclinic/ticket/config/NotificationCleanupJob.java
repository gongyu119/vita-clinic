package com.vitaclinic.ticket.config;

import com.vitaclinic.ticket.store.AuditStore;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** 定期清理过期站内通知，避免列表无限堆积 */
@Component
public class NotificationCleanupJob {

  private final AuditStore auditStore;

  public NotificationCleanupJob(AuditStore auditStore) {
    this.auditStore = auditStore;
  }

  /** 默认每 30 分钟跑一次；打开通知列表时也会顺带清理 */
  @Scheduled(fixedDelayString = "${vita.notifications.cleanup-interval-ms:1800000}")
  public void cleanup() {
    auditStore.purgeExpiredNotifications();
  }
}
