package com.vitaclinic.ticket.persist;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface NotificationRepository extends JpaRepository<NotificationEntity, String> {
  List<NotificationEntity> findByUserIdOrderByCreatedAtDesc(String userId);

  long countByUserIdAndReadFalse(String userId);

  @Modifying(clearAutomatically = true)
  @Query("update NotificationEntity n set n.read = true where n.userId = :userId and n.read = false")
  int markAllRead(@Param("userId") String userId);
}
