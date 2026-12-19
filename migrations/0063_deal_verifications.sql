-- Verified deals: the member's own money is really in a deal they shared. Either the company confirms it
-- from a one-click link, or the member uploads proof that an admin checks. The proof file is never kept
-- here: it waits in the PROOFS bucket until it is reviewed (or 14 days pass), then is deleted. Only its hash stays.
ALTER TABLE deals ADD COLUMN verified_at INTEGER;
ALTER TABLE deals ADD COLUMN verified_how TEXT CHECK (verified_how IN ('company', 'proof'));

-- Deals shared before verification existed keep counting toward plaques, the Swan List, the league and Data
-- for 30 days from this migration. Verifying in that time keeps them counting for good.
ALTER TABLE deals ADD COLUMN verify_by INTEGER;
UPDATE deals SET verify_by = CAST(strftime('%s', 'now') AS INTEGER) + 30 * 86400;

CREATE TABLE deal_verifications (
  id            TEXT PRIMARY KEY,
  deal_id       TEXT NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  member_id     TEXT NOT NULL REFERENCES users(id),
  method        TEXT NOT NULL CHECK (method IN ('company', 'proof')),
  founder_email TEXT,              -- cleared once the founder answers or the request ends
  token_hash    TEXT UNIQUE,       -- the founder's link, hashed; cleared with the email
  file_key      TEXT,              -- the proof's place in PROOFS; cleared once the file is deleted
  file_name     TEXT,
  file_type     TEXT,
  file_size     INTEGER,
  file_hash     TEXT,              -- sha256 of the proof, kept for good
  status        TEXT NOT NULL CHECK (status IN ('waiting', 'not_yet', 'verified', 'declined', 'rejected', 'expired', 'canceled')),
  reason        TEXT,              -- an admin's reason for "not enough"
  decided_by    TEXT,              -- the admin who decided a proof
  created_at    INTEGER NOT NULL,
  decided_at    INTEGER
);
CREATE INDEX deal_verifications_deal ON deal_verifications(deal_id, created_at);
CREATE INDEX deal_verifications_open ON deal_verifications(status, method, created_at);
