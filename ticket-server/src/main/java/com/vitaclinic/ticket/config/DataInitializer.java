package com.vitaclinic.ticket.config;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vitaclinic.ticket.model.ChatMessage;
import com.vitaclinic.ticket.model.FollowupRecord;
import com.vitaclinic.ticket.persist.UserEntity;
import com.vitaclinic.ticket.persist.UserRepository;
import com.vitaclinic.ticket.store.FollowupStore;
import java.io.InputStream;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** 首次启动写入演示账号 + 20 条种子随访（已有数据则跳过） */
@Component
public class DataInitializer implements ApplicationRunner {

  private static final Logger log = LoggerFactory.getLogger(DataInitializer.class);

  private final UserRepository userRepository;
  private final FollowupStore followupStore;
  private final ObjectMapper objectMapper;

  public DataInitializer(
      UserRepository userRepository, FollowupStore followupStore, ObjectMapper objectMapper) {
    this.userRepository = userRepository;
    this.followupStore = followupStore;
    this.objectMapper = objectMapper;
  }

  @Override
  @Transactional
  public void run(ApplicationArguments args) throws Exception {
    ensureDemoUser();
    seedFollowupsIfEmpty();
  }

  private void ensureDemoUser() {
    if (userRepository.findByUsername("patient").isPresent()) {
      return;
    }
    UserEntity user = new UserEntity();
    user.setId(FollowupStore.DEMO_USER_ID);
    user.setUsername("patient");
    user.setPassword("123456");
    user.setDisplayName("张三");
    userRepository.save(user);
    log.info("已初始化演示用户 patient / 123456");
  }

  private void seedFollowupsIfEmpty() throws Exception {
    if (followupStore.countByUser(FollowupStore.DEMO_USER_ID) > 0) {
      return;
    }
    try (InputStream in = new ClassPathResource("seed-followups.json").getInputStream()) {
      List<SeedItem> seeds = objectMapper.readValue(in, new TypeReference<>() {});
      Instant now = Instant.now();
      int index = 1;
      for (SeedItem seed : seeds) {
        FollowupRecord record = new FollowupRecord();
        record.setId("FU-" + String.format("%02d", index++));
        record.setUserId(FollowupStore.DEMO_USER_ID);
        record.setTitle(seed.title());
        record.setKind(seed.kind());
        record.setHospital(seed.hospital());
        record.setDepartment(seed.department());
        record.setSummary(seed.summary());
        record.setStatus(seed.status());
        Instant created = now.minus(seed.daysAgo(), ChronoUnit.DAYS);
        record.setCreatedAt(created);
        record.setUpdatedAt(created.plus(2, ChronoUnit.HOURS));
        List<ChatMessage> messages = new ArrayList<>();
        if (seed.messages() != null) {
          for (SeedMsg m : seed.messages()) {
            messages.add(new ChatMessage(m.role(), m.content()));
          }
        }
        record.setMessages(messages);
        followupStore.saveNew(record);
      }
      log.info("已初始化 {} 条演示随访数据到 MySQL", seeds.size());
    }
  }

  private record SeedMsg(String role, String content) {}

  private record SeedItem(
      String title,
      String kind,
      String hospital,
      String department,
      String summary,
      String status,
      long daysAgo,
      List<SeedMsg> messages) {}
}
