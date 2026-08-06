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

/** 首次启动写入演示账号 + 种子随访；已有库则补齐医院问诊公开信息 */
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
    enrichHospitalPublicInfoIfNeeded();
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
    List<SeedItem> seeds = loadSeeds();
    Instant now = Instant.now();
    int index = 1;
    for (SeedItem seed : seeds) {
      FollowupRecord record = toRecord(seed, "FU-" + String.format("%02d", index++), now);
      followupStore.saveNew(record);
    }
    log.info("已初始化 {} 条演示随访数据到 MySQL", seeds.size());
  }

  /** 旧库已有 HOSPITAL 记录但缺医生/电话时，按标题回填公开信息 */
  private void enrichHospitalPublicInfoIfNeeded() throws Exception {
    long missing = followupStore.countHospitalMissingDoctor(FollowupStore.DEMO_USER_ID);
    if (missing <= 0) {
      return;
    }
    List<SeedItem> seeds = loadSeeds();
    int updated = 0;
    for (SeedItem seed : seeds) {
      if (!"HOSPITAL".equals(seed.kind())) {
        continue;
      }
      List<ChatMessage> messages = toMessages(seed);
      boolean ok =
          followupStore.enrichHospitalMeta(
              FollowupStore.DEMO_USER_ID,
              seed.title(),
              new FollowupStore.HospitalMeta(
                  seed.hospital(),
                  seed.department(),
                  seed.hospitalAddress(),
                  seed.phoneMain(),
                  seed.phoneAppoint(),
                  seed.doctorName(),
                  seed.doctorTitle(),
                  seed.doctorSpecialty(),
                  seed.sourceUrl(),
                  seed.summary()),
              messages);
      if (ok) {
        updated++;
      }
    }
    log.info("已为 {} 条医院问诊档案补齐公开医院/医生信息", updated);
  }

  private List<SeedItem> loadSeeds() throws Exception {
    try (InputStream in = new ClassPathResource("seed-followups.json").getInputStream()) {
      return objectMapper.readValue(in, new TypeReference<>() {});
    }
  }

  private FollowupRecord toRecord(SeedItem seed, String id, Instant now) {
    FollowupRecord record = new FollowupRecord();
    record.setId(id);
    record.setUserId(FollowupStore.DEMO_USER_ID);
    record.setTitle(seed.title());
    record.setKind(seed.kind());
    record.setHospital(seed.hospital());
    record.setDepartment(seed.department());
    record.setHospitalAddress(seed.hospitalAddress());
    record.setPhoneMain(seed.phoneMain());
    record.setPhoneAppoint(seed.phoneAppoint());
    record.setDoctorName(seed.doctorName());
    record.setDoctorTitle(seed.doctorTitle());
    record.setDoctorSpecialty(seed.doctorSpecialty());
    record.setSourceUrl(seed.sourceUrl());
    record.setSummary(seed.summary());
    record.setStatus(seed.status());
    Instant created = now.minus(seed.daysAgo(), ChronoUnit.DAYS);
    record.setCreatedAt(created);
    record.setUpdatedAt(created.plus(2, ChronoUnit.HOURS));
    record.setMessages(toMessages(seed));
    return record;
  }

  private static List<ChatMessage> toMessages(SeedItem seed) {
    List<ChatMessage> messages = new ArrayList<>();
    if (seed.messages() != null) {
      for (SeedMsg m : seed.messages()) {
        messages.add(new ChatMessage(m.role(), m.content()));
      }
    }
    return messages;
  }

  private record SeedMsg(String role, String content) {}

  private record SeedItem(
      String title,
      String kind,
      String hospital,
      String department,
      String hospitalAddress,
      String phoneMain,
      String phoneAppoint,
      String doctorName,
      String doctorTitle,
      String doctorSpecialty,
      String sourceUrl,
      String summary,
      String status,
      long daysAgo,
      List<SeedMsg> messages) {}
}
