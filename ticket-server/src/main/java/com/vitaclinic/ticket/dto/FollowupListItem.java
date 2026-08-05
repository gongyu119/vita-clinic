package com.vitaclinic.ticket.dto;

import com.vitaclinic.ticket.model.FollowupRecord;
import java.time.Instant;

/** 列表项（不含完整对话，详情另取） */
public class FollowupListItem {
  private String id;
  private String title;
  private String kind;
  private String hospital;
  private String department;
  private String summary;
  private String status;
  private Instant createdAt;
  private Instant updatedAt;
  private int messageCount;
  private String sourceSessionId;
  private boolean fromLiveChat;

  public static FollowupListItem from(FollowupRecord r) {
    FollowupListItem item = new FollowupListItem();
    item.id = r.getId();
    item.title = r.getTitle();
    item.kind = r.getKind();
    item.hospital = r.getHospital();
    item.department = r.getDepartment();
    item.summary = r.getSummary();
    item.status = r.getStatus();
    item.createdAt = r.getCreatedAt();
    item.updatedAt = r.getUpdatedAt();
    item.messageCount = r.getMessages() == null ? 0 : r.getMessages().size();
    item.sourceSessionId = r.getSourceSessionId();
    item.fromLiveChat = r.getSourceSessionId() != null && !r.getSourceSessionId().isBlank();
    return item;
  }

  public String getId() {
    return id;
  }

  public String getTitle() {
    return title;
  }

  public String getKind() {
    return kind;
  }

  public String getHospital() {
    return hospital;
  }

  public String getDepartment() {
    return department;
  }

  public String getSummary() {
    return summary;
  }

  public String getStatus() {
    return status;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }

  public Instant getUpdatedAt() {
    return updatedAt;
  }

  public int getMessageCount() {
    return messageCount;
  }

  public String getSourceSessionId() {
    return sourceSessionId;
  }

  public boolean isFromLiveChat() {
    return fromLiveChat;
  }
}
