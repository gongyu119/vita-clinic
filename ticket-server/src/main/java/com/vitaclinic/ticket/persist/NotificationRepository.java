package com.vitaclinic.ticket.persist;

import java.time.Instant;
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

  /** 删除已读且早于 cutoff 的通知 */
  @Modifying(clearAutomatically = true)
  @Query("delete from NotificationEntity n where n.read = true and n.createdAt < :cutoff")
  int deleteReadBefore(@Param("cutoff") Instant cutoff);

  /** 删除任意早于 cutoff 的通知（含未读） */
  @Modifying(clearAutomatically = true)
  @Query("delete from NotificationEntity n where n.createdAt < :cutoff")
  int deleteAllBefore(@Param("cutoff") Instant cutoff);
}
