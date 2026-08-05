package com.vitaclinic.ticket.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import java.util.List;

/** 前端问诊会话同步到「我的随访」 */
public class SyncFollowupRequest {

  @NotBlank private String sourceSessionId;
  private String title;
  /** LLM_CHAT | HOSPITAL，默认 LLM_CHAT */
  private String kind = "LLM_CHAT";
  private String hospital;
  private String department;
  private String summary;

  @NotEmpty @Valid private List<SyncMessage> messages;

  public String getSourceSessionId() {
    return sourceSessionId;
  }

  public void setSourceSessionId(String sourceSessionId) {
    this.sourceSessionId = sourceSessionId;
  }

  public String getTitle() {
    return title;
  }

  public void setTitle(String title) {
    this.title = title;
  }

  public String getKind() {
    return kind;
  }

  public void setKind(String kind) {
    this.kind = kind;
  }

  public String getHospital() {
    return hospital;
  }

  public void setHospital(String hospital) {
    this.hospital = hospital;
  }

  public String getDepartment() {
    return department;
  }

  public void setDepartment(String department) {
    this.department = department;
  }

  public String getSummary() {
    return summary;
  }

  public void setSummary(String summary) {
    this.summary = summary;
  }

  public List<SyncMessage> getMessages() {
    return messages;
  }

  public void setMessages(List<SyncMessage> messages) {
    this.messages = messages;
  }

  public static class SyncMessage {
    @NotBlank private String role;
    @NotBlank private String content;

    public String getRole() {
      return role;
    }

    public void setRole(String role) {
      this.role = role;
    }

    public String getContent() {
      return content;
    }

    public void setContent(String content) {
      this.content = content;
    }
  }
}
