-- Dec 15, 2026 (Jonathan): founders tick three boxes before they start the AI interview or send an application.
-- (a) how their pitch is shared and (b) the build-not-extract standard are required; (c) inclusion in Stag Hunt
-- Data is optional and unticked by default. Each answer is saved with the time it was given. data_ok = 1 only when
-- the founder ticked (c); Stag Hunt Data must count only applications with data_ok = 1.
ALTER TABLE applications ADD COLUMN consent_sharing_at INTEGER;
ALTER TABLE applications ADD COLUMN consent_standard_at INTEGER;
ALTER TABLE applications ADD COLUMN data_ok INTEGER NOT NULL DEFAULT 0;
ALTER TABLE applications ADD COLUMN data_ok_at INTEGER;
ALTER TABLE interviews ADD COLUMN consent_sharing_at INTEGER;
ALTER TABLE interviews ADD COLUMN consent_standard_at INTEGER;
ALTER TABLE interviews ADD COLUMN data_ok INTEGER NOT NULL DEFAULT 0;
ALTER TABLE interviews ADD COLUMN data_ok_at INTEGER;
