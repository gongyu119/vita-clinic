package com.vitaclinic.ticket;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

/** 工单编号：网站-AI协作-企业级智能工单协作系统 */
@SpringBootApplication
@EnableScheduling
public class TicketServerApplication {

  public static void main(String[] args) {
    SpringApplication.run(TicketServerApplication.class, args);
  }
}
