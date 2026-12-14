-- Dec 14 (Jonathan: fake pitches are "a cybersecurity threat"): an application waits here until the founder types the
-- 6-digit code we email them. Only then does it become a real application that members or a firm can see.
-- Rows older than a day are deleted by the nightly cleanup.
CREATE TABLE IF NOT EXISTS pending_applications (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  body TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  tries INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
