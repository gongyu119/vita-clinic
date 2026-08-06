package com.vitaclinic.ticket.model;

/** 单条问答消息 */
public class ChatMessage {
  private String role;
  private String content;
  /** 用户上传图片（data URL 或可访问 URL），可选 */
  private String image;

  public ChatMessage() {}

  public ChatMessage(String role, String content) {
    this.role = role;
    this.content = content;
  }

  public ChatMessage(String role, String content, String image) {
    this.role = role;
    this.content = content;
    this.image = image;
  }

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

  public String getImage() {
    return image;
  }

  public void setImage(String image) {
    this.image = image;
  }
}
