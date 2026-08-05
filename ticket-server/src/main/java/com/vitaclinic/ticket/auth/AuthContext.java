package com.vitaclinic.ticket.auth;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
public class AuthContext {

  public static final String ATTR_USER_ID = "authUserId";

  public String requireUserId(HttpServletRequest request) {
    Object attr = request.getAttribute(ATTR_USER_ID);
    if (attr instanceof String userId && !userId.isBlank()) {
      return userId;
    }
    throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "请先登录");
  }
}
