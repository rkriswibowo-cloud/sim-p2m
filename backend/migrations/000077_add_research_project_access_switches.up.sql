ALTER TABLE grant_periods
 ADD COLUMN allow_lecturer_contracts BOOLEAN NOT NULL DEFAULT FALSE,
 ADD COLUMN allow_lecturer_monev BOOLEAN NOT NULL DEFAULT FALSE;
