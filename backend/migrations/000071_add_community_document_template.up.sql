ALTER TABLE grant_scheme_versions
  ADD COLUMN community_template ENUM('general','sister_school') NOT NULL DEFAULT 'general';
