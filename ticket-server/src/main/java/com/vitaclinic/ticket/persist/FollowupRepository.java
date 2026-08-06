package com.vitaclinic.ticket.persist;

import java.time.Instant;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface FollowupRepository extends JpaRepository<FollowupEntity, String> {

  Optional<FollowupEntity> findByIdAndUserId(String id, String userId);

  Optional<FollowupEntity> findByUserIdAndSourceSessionId(String userId, String sourceSessionId);

  java.util.List<FollowupEntity> findByUserIdAndKind(String userId, String kind);

  Optional<FollowupEntity> findFirstByUserIdAndTitle(String userId, String title);

  long countByUserId(String userId);

  @Query(
      """
      SELECT f FROM FollowupEntity f
      WHERE f.userId = :userId
        AND (:fromTime IS NULL OR f.updatedAt >= :fromTime)
        AND (:toTime IS NULL OR f.updatedAt <= :toTime)
        AND (
          :keyword = ''
          OR LOWER(f.id) LIKE LOWER(CONCAT('%', :keyword, '%'))
          OR LOWER(f.title) LIKE LOWER(CONCAT('%', :keyword, '%'))
        )
      """)
  Page<FollowupEntity> search(
      @Param("userId") String userId,
      @Param("fromTime") Instant fromTime,
      @Param("toTime") Instant toTime,
      @Param("keyword") String keyword,
      Pageable pageable);
}
