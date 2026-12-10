-- Dec 10, 2026 (Jonathan): firm links. One per member account: a fund or family office's own apply link
-- (staghunts.com/f/<slug>). The webhook address is kept encrypted (AES-GCM, key from AUTH_SECRET), like the
-- calendar token, so the monthly backup never carries it. A link works only once an admin approves it.
CREATE TABLE IF NOT EXISTS firm_links (
  user_id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  webhook_box TEXT,
  webhook_host TEXT,
  approved_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  last_sent_at INTEGER,
  last_status TEXT
);
-- Which firm link a founder applied through, and when they said yes to sending it to that firm.
ALTER TABLE applications ADD COLUMN firm_user_id TEXT;
ALTER TABLE applications ADD COLUMN firm_consent_at INTEGER;
ALTER TABLE applications ADD COLUMN firm_sent_at INTEGER;
