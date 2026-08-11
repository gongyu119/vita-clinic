package com.vitaclinic.ticket.model;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/** 面向用户的个人问诊 / LLM 问答记录 */
public class FollowupRecord {
  private String id;
  private String userId;
  /** 前端问诊会话 id，用于同一会话多次同步时覆盖更新 */
  private String sourceSessionId;
  private String title;
  /** LLM_CHAT | HOSPITAL */
  private String kind;
  private String hospital;
  private String department;
  /** 医院公开地址（可官网核对） */
  private String hospitalAddress;
  /** 医院总机 / 服务热线 */
  private String phoneMain;
  /** 预约挂号电话（多为 114 或医院预约专线） */
  private String phoneAppoint;
  private String doctorName;
  private String doctorTitle;
  /** 医生公开擅长方向 */
  private String doctorSpecialty;
  /** 信息来源链接（医院/科室/医生介绍页） */
  private String sourceUrl;
  /** 医院卡片封面（public/hospitals） */
  private String imageUrl;
  private String summary;
  /** FOLLOWING | DONE */
  private String status;
  private Instant createdAt;
  private Instant updatedAt;
  private List<ChatMessage> messages = new ArrayList<>();

  public String getId() {
    return id;
  }

  public void setId(String id) {
    this.id = id;
  }

  public String getUserId() {
    return userId;
  }

  public void setUserId(String userId) {
    this.userId = userId;
  }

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

  public String getHospitalAddress() {
    return hospitalAddress;
  }

  public void setHospitalAddress(String hospitalAddress) {
    this.hospitalAddress = hospitalAddress;
  }

  public String getPhoneMain() {
    return phoneMain;
  }

  public void setPhoneMain(String phoneMain) {
    this.phoneMain = phoneMain;
  }

  public String getPhoneAppoint() {
    return phoneAppoint;
  }

  public void setPhoneAppoint(String phoneAppoint) {
    this.phoneAppoint = phoneAppoint;
  }

  public String getDoctorName() {
    return doctorName;
  }

  public void setDoctorName(String doctorName) {
    this.doctorName = doctorName;
  }

  public String getDoctorTitle() {
    return doctorTitle;
  }

  public void setDoctorTitle(String doctorTitle) {
    this.doctorTitle = doctorTitle;
  }

  public String getDoctorSpecialty() {
    return doctorSpecialty;
  }

  public void setDoctorSpecialty(String doctorSpecialty) {
    this.doctorSpecialty = doctorSpecialty;
  }

  public String getSourceUrl() {
    return sourceUrl;
  }

  public void setSourceUrl(String sourceUrl) {
    this.sourceUrl = sourceUrl;
  }

  public String getImageUrl() {
    return imageUrl;
  }

  public void setImageUrl(String imageUrl) {
    this.imageUrl = imageUrl;
  }

  public String getSummary() {
    return summary;
  }

  public void setSummary(String summary) {
    this.summary = summary;
  }

  public String getStatus() {
    return status;
  }

  public void setStatus(String status) {
    this.status = status;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }

  public void setCreatedAt(Instant createdAt) {
    this.createdAt = createdAt;
  }

  public Instant getUpdatedAt() {
    return updatedAt;
  }

  public void setUpdatedAt(Instant updatedAt) {
    this.updatedAt = updatedAt;
  }

  public List<ChatMessage> getMessages() {
    return messages;
  }

  public void setMessages(List<ChatMessage> messages) {
    this.messages = messages;
  }
}
