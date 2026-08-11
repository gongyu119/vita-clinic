package com.vitaclinic.ticket.persist;

import com.vitaclinic.ticket.model.ChatMessage;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "followup_records")
public class FollowupEntity {

  @Id
  @Column(length = 64)
  private String id;

  @Column(name = "user_id", nullable = false, length = 64)
  private String userId;

  @Column(name = "source_session_id", length = 64)
  private String sourceSessionId;

  @Column(nullable = false, length = 200)
  private String title;

  @Column(nullable = false, length = 32)
  private String kind;

  @Column(length = 120)
  private String hospital;

  @Column(length = 120)
  private String department;

  @Column(name = "hospital_address", length = 240)
  private String hospitalAddress;

  @Column(name = "phone_main", length = 64)
  private String phoneMain;

  @Column(name = "phone_appoint", length = 64)
  private String phoneAppoint;

  @Column(name = "doctor_name", length = 80)
  private String doctorName;

  @Column(name = "doctor_title", length = 120)
  private String doctorTitle;

  @Column(name = "doctor_specialty", length = 400)
  private String doctorSpecialty;

  @Column(name = "source_url", length = 500)
  private String sourceUrl;

  @Column(name = "image_url", length = 300)
  private String imageUrl;

  @Column(length = 500)
  private String summary;

  @Column(nullable = false, length = 32)
  private String status;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt;

  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt;

  @Convert(converter = ChatMessageListConverter.class)
  @Column(name = "messages_json", nullable = false, columnDefinition = "LONGTEXT")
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
