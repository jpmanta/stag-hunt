-- Dec 14 (Jonathan: "reapply, like with seasons"): each application carries its Hunting Season (src/season.js), the
-- application it follows from the same founder (prev_id), and their answer to "What's changed since last time?".
-- app_updates holds short progress notes a founder posts after applying ("Signed our first customer").
ALTER TABLE applications ADD COLUMN season TEXT;
ALTER TABLE applications ADD COLUMN prev_id TEXT;
ALTER TABLE applications ADD COLUMN what_changed TEXT;
CREATE TABLE IF NOT EXISTS app_updates (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS app_updates_app ON app_updates(application_id, created_at);
