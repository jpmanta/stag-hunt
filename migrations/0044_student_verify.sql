-- Dec 7: students prove they own a school email (6-digit code) before the $12/year Weekly checkout.
-- token goes to Stripe as client_reference_id, so the webhook turns the Weekly on for the verified address.
CREATE TABLE IF NOT EXISTS student_verify (
  email TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  verified_at INTEGER,
  token TEXT
);
CREATE INDEX IF NOT EXISTS student_verify_token ON student_verify (token);
