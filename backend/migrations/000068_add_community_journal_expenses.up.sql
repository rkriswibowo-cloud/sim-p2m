ALTER TABLE community_journal
 ADD COLUMN progress TINYINT UNSIGNED NULL,
 ADD COLUMN file_number VARCHAR(100) NOT NULL DEFAULT '',
 ADD COLUMN cost_category VARCHAR(200) NOT NULL DEFAULT '',
 ADD COLUMN amount_idr BIGINT UNSIGNED NOT NULL DEFAULT 0,
 ADD CONSTRAINT ck_community_journal_progress CHECK (progress IS NULL OR progress <= 100);
