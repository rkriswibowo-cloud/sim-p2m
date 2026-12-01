CREATE TABLE community_journal (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 proposal_id BIGINT UNSIGNED NOT NULL,
 entry_date DATE NOT NULL,
 activity VARCHAR(3000) NOT NULL,
 result VARCHAR(3000) NOT NULL,
 obstacle VARCHAR(3000) NOT NULL,
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 INDEX ix_community_journal_proposal (proposal_id,entry_date,id),
 FOREIGN KEY (proposal_id) REFERENCES community_proposals(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
