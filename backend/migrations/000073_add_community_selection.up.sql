ALTER TABLE community_proposals
 ADD COLUMN selection_status ENUM('submitted','admin_revision','admin_verified','under_review','review_completed','rejected_admin') NOT NULL DEFAULT 'submitted',
 ADD COLUMN selection_note VARCHAR(500) NOT NULL DEFAULT '',
 ADD COLUMN reviewer_user_id BIGINT UNSIGNED NULL,
 ADD COLUMN funding_decision ENUM('pending','funded','not_funded') NOT NULL DEFAULT 'pending',
 ADD COLUMN approved_budget_idr BIGINT UNSIGNED NULL,
 ADD COLUMN funding_required_for_reporting BOOLEAN NOT NULL DEFAULT FALSE;
