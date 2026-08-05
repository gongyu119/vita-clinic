package com.vitaclinic.ticket.dto;

import com.vitaclinic.ticket.persist.NotificationEntity;
import java.time.Instant;

public class NotificationItem {
  private String id;
  private String title;
  private String body;
  private String followupId;
  private boolean read;
  private Instant createdAt;

  public static NotificationItem from(NotificationEntity e) {
    NotificationItem item = new NotificationItem();
    item.id = e.getId();
    item.title = e.getTitle();
    item.body = e.getBody();
    item.followupId = e.getFollowupId();
    item.read = e.isRead();
    item.createdAt = e.getCreatedAt();
    return item;
  }

  public String getId() {
    return id;
  }

  public String getTitle() {
    return title;
  }

  public String getBody() {
    return body;
  }

  public String getFollowupId() {
    return followupId;
  }

  public boolean isRead() {
    return read;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }
}
