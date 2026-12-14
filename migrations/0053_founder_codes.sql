-- Dec 14 (Jonathan: fake pitches are "a cybersecurity threat"; YC has founders make an account first): a founder
-- confirms their email with a 6-digit code before the interview or the form. One row per code sent; only a hash of
-- the code is kept. Rows older than a day are deleted by the nightly cleanup.
CREATE TABLE IF NOT EXISTS founder_codes (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  tries INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
