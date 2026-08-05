package com.vitaclinic.ticket.persist;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "followup_activities")
public class ActivityEntity {

  @Id
  @Column(length = 64)
  private String id;

  @Column(name = "followup_id", nullable = false, length = 64)
  private String followupId;

  @Column(name = "actor_id", length = 64)
  private String actorId;

  @Column(name = "actor_name", nullable = false, length = 64)
  private String actorName;

  /** SYNCED | UPDATED | DELETED */
  @Column(nullable = false, length = 32)
  private String action;

  @Column(nullable = false, length = 500)
  private String detail;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt;

  public String getId() {
    return id;
  }

  public void setId(String id) {
    this.id = id;
  }

  public String getFollowupId() {
    return followupId;
  }

  public void setFollowupId(String followupId) {
    this.followupId = followupId;
  }

  public String getActorId() {
    return actorId;
  }

  public void setActorId(String actorId) {
    this.actorId = actorId;
  }

  public String getActorName() {
    return actorName;
  }

  public void setActorName(String actorName) {
    this.actorName = actorName;
  }

  public String getAction() {
    return action;
  }

  public void setAction(String action) {
    this.action = action;
  }

  public String getDetail() {
    return detail;
  }

  public void setDetail(String detail) {
    this.detail = detail;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }

  public void setCreatedAt(Instant createdAt) {
    this.createdAt = createdAt;
  }
}
