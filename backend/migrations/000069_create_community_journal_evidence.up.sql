CREATE TABLE community_journal_evidence (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 journal_id BIGINT UNSIGNED NOT NULL,
 filename VARCHAR(200) NOT NULL,
 mime VARCHAR(100) NOT NULL,
 content MEDIUMBLOB NOT NULL,
 INDEX ix_community_journal_evidence (journal_id,id),
 FOREIGN KEY (journal_id) REFERENCES community_journal(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
