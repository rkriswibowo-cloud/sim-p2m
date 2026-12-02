ALTER TABLE reviewers
 ADD COLUMN user_id BIGINT UNSIGNED NULL,
 ADD UNIQUE KEY uq_reviewer_account (institution_id,user_id),
 ADD FOREIGN KEY (institution_id,user_id) REFERENCES memberships(institution_id,user_id);
