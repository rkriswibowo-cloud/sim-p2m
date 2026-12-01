CREATE TABLE community_final_reports (
 proposal_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
 payload JSON NOT NULL,
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 FOREIGN KEY (proposal_id) REFERENCES community_proposals(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
