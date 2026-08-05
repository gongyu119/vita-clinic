package com.vitaclinic.ticket.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.nio.charset.StandardCharsets;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

@Component
public class AuthInterceptor implements HandlerInterceptor {

  private final AuthStore authStore;

  public AuthInterceptor(AuthStore authStore) {
    this.authStore = authStore;
  }

  @Override
  public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler)
      throws Exception {
    if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
      return true;
    }
    String header = request.getHeader("Authorization");
    if (header == null || !header.startsWith("Bearer ")) {
      writeUnauthorized(response);
      return false;
    }
    String token = header.substring(7).trim();
    var userId = authStore.resolveUserId(token);
    if (userId.isEmpty()) {
      writeUnauthorized(response);
      return false;
    }
    request.setAttribute(AuthContext.ATTR_USER_ID, userId.get());
    return true;
  }

  private static void writeUnauthorized(HttpServletResponse response) throws Exception {
    response.setStatus(HttpStatus.UNAUTHORIZED.value());
    response.setCharacterEncoding(StandardCharsets.UTF_8.name());
    response.setContentType(MediaType.APPLICATION_JSON_VALUE);
    response.getWriter().write("{\"message\":\"请先登录\"}");
  }
}
