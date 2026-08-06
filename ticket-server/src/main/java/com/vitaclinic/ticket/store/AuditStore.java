package com.vitaclinic.ticket.store;

import com.vitaclinic.ticket.persist.ActivityEntity;
import com.vitaclinic.ticket.persist.ActivityRepository;
import com.vitaclinic.ticket.persist.NotificationEntity;
import com.vitaclinic.ticket.persist.NotificationRepository;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** 操作记录 + 站内通知 */
@Component
public class AuditStore {

  private static final Logger log = LoggerFactory.getLogger(AuditStore.class);

  private final ActivityRepository activityRepository;
  private final NotificationRepository notificationRepository;
  private final Duration readTtl;
  private final Duration unreadTtl;

  public AuditStore(
      ActivityRepository activityRepository,
      NotificationRepository notificationRepository,
      @Value("${vita.notifications.read-ttl-hours:48}") long readTtlHours,
      @Value("${vita.notifications.unread-ttl-hours:168}") long unreadTtlHours) {
    this.activityRepository = activityRepository;
    this.notificationRepository = notificationRepository;
    this.readTtl = Duration.ofHours(Math.max(1, readTtlHours));
    this.unreadTtl = Duration.ofHours(Math.max(readTtlHours, unreadTtlHours));
  }

  public List<ActivityEntity> listActivities(String followupId) {
    return activityRepository.findByFollowupIdOrderByCreatedAtDesc(followupId);
  }

  @Transactional
  public List<NotificationEntity> listNotifications(String userId) {
    Instant now = Instant.now();
    notificationRepository.deleteReadBefore(now.minus(readTtl));
    notificationRepository.deleteAllBefore(now.minus(unreadTtl));
    return notificationRepository.findByUserIdOrderByCreatedAtDesc(userId);
  }

  public long countUnread(String userId) {
    return notificationRepository.countByUserIdAndReadFalse(userId);
  }

  /**
   * 自动清理过期通知：已读保留较短时间，未读保留更久；超过上限一律删除。
   *
   * @return 本次删除条数
   */
  @Transactional
  public int purgeExpiredNotifications() {
    Instant now = Instant.now();
    int removedRead = notificationRepository.deleteReadBefore(now.minus(readTtl));
    int removedOld = notificationRepository.deleteAllBefore(now.minus(unreadTtl));
    int total = removedRead + removedOld;
    if (total > 0) {
      log.info(
          "已清理过期通知 {} 条（已读>{}h={}, 全部>{}h={})",
          total,
          readTtl.toHours(),
          removedRead,
          unreadTtl.toHours(),
          removedOld);
    }
    return total;
  }

  @Transactional
  public int markAllRead(String userId) {
    return notificationRepository.markAllRead(userId);
  }

  @Transactional
  public void record(
      String followupId,
      String userId,
      String actorId,
      String actorName,
      String action,
      String detail,
      String noticeTitle,
      String noticeBody) {
    Instant now = Instant.now();

    ActivityEntity activity = new ActivityEntity();
    activity.setId("ACT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
    activity.setFollowupId(followupId);
    activity.setActorId(actorId);
    activity.setActorName(actorName == null || actorName.isBlank() ? "用户" : actorName);
    activity.setAction(action);
    activity.setDetail(detail == null ? "" : detail);
    activity.setCreatedAt(now);
    activityRepository.save(activity);

    NotificationEntity notice = new NotificationEntity();
    notice.setId("NT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
    notice.setUserId(userId);
    notice.setTitle(noticeTitle);
    notice.setBody(noticeBody);
    notice.setFollowupId(followupId);
    notice.setRead(false);
    notice.setCreatedAt(now);
    notificationRepository.save(notice);
  }

  /** 删除档案前：只发通知，并清掉该档案的操作记录 */
  @Transactional
  public void recordDeleteNotice(
      String followupId, String userId, String actorName, String title) {
    Instant now = Instant.now();
    NotificationEntity notice = new NotificationEntity();
    notice.setId("NT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
    notice.setUserId(userId);
    notice.setTitle("档案已删除：" + shortTitle(title));
    notice.setBody((actorName == null ? "用户" : actorName) + " 删除了诊疗档案");
    notice.setFollowupId(followupId);
    notice.setRead(false);
    notice.setCreatedAt(now);
    notificationRepository.save(notice);
    activityRepository.deleteByFollowupId(followupId);
  }

  private static String shortTitle(String title) {
    if (title == null || title.isBlank()) {
      return "未命名";
    }
    String t = title.trim();
    return t.length() > 20 ? t.substring(0, 20) + "…" : t;
  }
}
