package com.vitaclinic.ticket.auth;

import com.vitaclinic.ticket.model.UserAccount;
import com.vitaclinic.ticket.persist.UserEntity;
import com.vitaclinic.ticket.persist.UserRepository;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/** 登录：用户在 MySQL；Token 仍放内存（重启需重新登录） */
@Component
public class AuthStore {

  private final UserRepository userRepository;
  private final Map<String, String> tokenToUserId = new ConcurrentHashMap<>();

  public AuthStore(UserRepository userRepository) {
    this.userRepository = userRepository;
  }

  public Optional<UserAccount> findByUsername(String username) {
    return userRepository.findByUsername(username).map(this::toAccount);
  }

  public Optional<UserAccount> findById(String userId) {
    return userRepository.findById(userId).map(this::toAccount);
  }

  public String issueToken(String userId) {
    String token = "tk_" + UUID.randomUUID().toString().replace("-", "");
    tokenToUserId.put(token, userId);
    return token;
  }

  public Optional<String> resolveUserId(String token) {
    if (token == null || token.isBlank()) {
      return Optional.empty();
    }
    return Optional.ofNullable(tokenToUserId.get(token.trim()));
  }

  public void revoke(String token) {
    if (token != null) {
      tokenToUserId.remove(token.trim());
    }
  }

  private UserAccount toAccount(UserEntity entity) {
    return new UserAccount(
        entity.getId(), entity.getUsername(), entity.getPassword(), entity.getDisplayName());
  }
}
