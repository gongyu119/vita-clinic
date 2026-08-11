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
  private String hospitalAddress;
  private String phoneMain;
  private String phoneAppoint;
  private String doctorName;
  private String doctorTitle;
  private String doctorSpecialty;
  private String sourceUrl;
  private String imageUrl;
  private String summary;
  /** FOLLOWING | DONE，可选；未传时由服务端按规则推断 */
  private String status;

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

  public List<SyncMessage> getMessages() {
    return messages;
  }

  public void setMessages(List<SyncMessage> messages) {
    this.messages = messages;
  }

  public static class SyncMessage {
    @NotBlank private String role;
    @NotBlank private String content;
    /** 用户上传图片（data URL），可选 */
    private String image;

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
}
