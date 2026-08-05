package com.vitaclinic.ticket.dto;

import com.vitaclinic.ticket.persist.ActivityEntity;
import java.time.Instant;

public class ActivityItem {
  private String id;
  private String followupId;
  private String actorName;
  private String action;
  private String detail;
  private Instant createdAt;

  public static ActivityItem from(ActivityEntity e) {
    ActivityItem item = new ActivityItem();
    item.id = e.getId();
    item.followupId = e.getFollowupId();
    item.actorName = e.getActorName();
    item.action = e.getAction();
    item.detail = e.getDetail();
    item.createdAt = e.getCreatedAt();
    return item;
  }

  public String getId() {
    return id;
  }

  public String getFollowupId() {
    return followupId;
  }

  public String getActorName() {
    return actorName;
  }

  public String getAction() {
    return action;
  }

  public String getDetail() {
    return detail;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }
}
