-- Trust, step one (Nov 28). Nobody can backdate a deal, quietly rewrite it, or hide that they said
-- they were investing. And Contact the sharer shares no email address until the sharer says yes.

-- The deal as it was the moment it was shared: the facts that matter for a record (company, website,
-- round, terms, smallest check), who shared it, when, and their statement that they invest their own money.
-- The server sets the time. The seal's hash goes into the sharer's own call on the chained ledger (0027).
-- No link to deals, so a deal an admin removes still leaves its seal behind.
CREATE TABLE deal_seals (
  deal_id   TEXT PRIMARY KEY,
  body      TEXT NOT NULL,        -- the snapshot, JSON
  hash      TEXT NOT NULL,        -- sha256(body)
  at        INTEGER NOT NULL
);
CREATE TRIGGER deal_seals_no_update BEFORE UPDATE ON deal_seals
  BEGIN SELECT RAISE(ABORT, 'deal seals are append only'); END;
CREATE TRIGGER deal_seals_no_delete BEFORE DELETE ON deal_seals
  BEGIN SELECT RAISE(ABORT, 'deal seals are append only'); END;

-- Every change to a sealed fact after sharing, kept for good and shown on the deal.
CREATE TABLE deal_edits (
  id        INTEGER PRIMARY KEY,
  deal_id   TEXT NOT NULL,
  field     TEXT NOT NULL,
  before    TEXT,
  after     TEXT,
  by        TEXT NOT NULL,
  at        INTEGER NOT NULL
);
CREATE INDEX deal_edits_deal ON deal_edits(deal_id, at);
CREATE TRIGGER deal_edits_no_update BEFORE UPDATE ON deal_edits
  BEGIN SELECT RAISE(ABORT, 'deal edits are append only'); END;
CREATE TRIGGER deal_edits_no_delete BEFORE DELETE ON deal_edits
  BEGIN SELECT RAISE(ABORT, 'deal edits are append only'); END;

-- When the sharer stated they are investing their own money in this round. Empty for deals shared before.
ALTER TABLE deals ADD COLUMN investing_at INTEGER;

-- Contact the sharer, double opt-in: a request waits until the sharer accepts or declines.
-- Requests from before this change were emailed to the sharer with the requester's address: 'emailed'.
ALTER TABLE intros ADD COLUMN note TEXT;
ALTER TABLE intros ADD COLUMN status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'accepted', 'declined', 'emailed'));
ALTER TABLE intros ADD COLUMN answered_at INTEGER;
UPDATE intros SET status = 'emailed' WHERE status = 'waiting';
