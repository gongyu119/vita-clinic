package com.vitaclinic.ticket.store;

import com.vitaclinic.ticket.persist.ActivityEntity;
import com.vitaclinic.ticket.persist.ActivityRepository;
import com.vitaclinic.ticket.persist.NotificationEntity;
import com.vitaclinic.ticket.persist.NotificationRepository;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** 操作记录 + 站内通知 */
@Component
public class AuditStore {

  private final ActivityRepository activityRepository;
  private final NotificationRepository notificationRepository;

  public AuditStore(
      ActivityRepository activityRepository, NotificationRepository notificationRepository) {
    this.activityRepository = activityRepository;
    this.notificationRepository = notificationRepository;
  }

  public List<ActivityEntity> listActivities(String followupId) {
    return activityRepository.findByFollowupIdOrderByCreatedAtDesc(followupId);
  }

  public List<NotificationEntity> listNotifications(String userId) {
    return notificationRepository.findByUserIdOrderByCreatedAtDesc(userId);
  }

  public long countUnread(String userId) {
    return notificationRepository.countByUserIdAndReadFalse(userId);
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
