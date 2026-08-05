package com.vitaclinic.ticket.dto;

public class LoginResponse {
  private String token;
  private String userId;
  private String displayName;
  private String username;

  public LoginResponse(String token, String userId, String displayName, String username) {
    this.token = token;
    this.userId = userId;
    this.displayName = displayName;
    this.username = username;
  }

  public String getToken() {
    return token;
  }

  public String getUserId() {
    return userId;
  }

  public String getDisplayName() {
    return displayName;
  }

  public String getUsername() {
    return username;
  }
}
