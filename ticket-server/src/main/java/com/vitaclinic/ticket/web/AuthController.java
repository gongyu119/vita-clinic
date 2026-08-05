package com.vitaclinic.ticket.web;

import com.vitaclinic.ticket.auth.AuthStore;
import com.vitaclinic.ticket.dto.LoginRequest;
import com.vitaclinic.ticket.dto.LoginResponse;
import com.vitaclinic.ticket.model.UserAccount;
import jakarta.validation.Valid;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

  private final AuthStore authStore;

  public AuthController(AuthStore authStore) {
    this.authStore = authStore;
  }

  @PostMapping("/login")
  public LoginResponse login(@Valid @RequestBody LoginRequest request) {
    UserAccount user =
        authStore
            .findByUsername(request.getUsername().trim())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "账号或密码错误"));
    if (!user.getPassword().equals(request.getPassword())) {
      throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "账号或密码错误");
    }
    String token = authStore.issueToken(user.getId());
    return new LoginResponse(token, user.getId(), user.getDisplayName(), user.getUsername());
  }

  @GetMapping("/me")
  public Map<String, String> me(@RequestHeader(value = "Authorization", required = false) String authorization) {
    String token = extract(authorization);
    String userId =
        authStore
            .resolveUserId(token)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "请先登录"));
    UserAccount user =
        authStore
            .findById(userId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "请先登录"));
    return Map.of(
        "userId", user.getId(),
        "username", user.getUsername(),
        "displayName", user.getDisplayName());
  }

  @PostMapping("/logout")
  public Map<String, String> logout(
      @RequestHeader(value = "Authorization", required = false) String authorization) {
    authStore.revoke(extract(authorization));
    return Map.of("message", "已退出");
  }

  private static String extract(String authorization) {
    if (authorization != null && authorization.startsWith("Bearer ")) {
      return authorization.substring(7).trim();
    }
    return null;
  }
}
