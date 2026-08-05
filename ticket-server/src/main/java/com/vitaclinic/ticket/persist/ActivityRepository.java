package com.vitaclinic.ticket.persist;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ActivityRepository extends JpaRepository<ActivityEntity, String> {
  List<ActivityEntity> findByFollowupIdOrderByCreatedAtDesc(String followupId);

  void deleteByFollowupId(String followupId);
}
