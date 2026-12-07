-- Dec 7, 2026 (Jonathan): live deal flow picks and the hottest pre-seed and seed rounds on the site, plus a weekly email.
-- These are public startups found in public sources by the deal flow agent, not deals members shared, so I9 and I6
-- are untouched. An item goes live only after the data QA agent marks it verified; it writes the row itself.
-- Anyone sees the company, one line and stage. The rest is for Stag Hunt Data subscribers (users.data_access) and admins.
CREATE TABLE IF NOT EXISTS feed_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('pick', 'round')),   -- pick: a deal flow pick; round: one of the week's hottest rounds
  company TEXT NOT NULL,
  one_liner TEXT NOT NULL,
  stage TEXT CHECK (stage IN ('pre_seed', 'seed')),
  amount TEXT,                 -- as the source states it, e.g. "$3M"
  lead TEXT,                   -- lead investor, if the source names one
  region TEXT,
  url TEXT,                    -- the company's site
  founders TEXT,
  why TEXT,                    -- why it could be a moonshot (picks) or why the round matters (rounds)
  best_fit TEXT,               -- angels, early-career investors, family offices, tier 2/3 firms
  unclear TEXT,                -- what still needs checking
  sources TEXT NOT NULL DEFAULT '[]',   -- JSON array of source links
  announced_on TEXT,           -- YYYY-MM-DD, when the round was announced, if known
  verified_at INTEGER NOT NULL,         -- when data QA marked it verified
  created_at INTEGER NOT NULL,
  removed_at INTEGER,          -- set instead of deleting, if a correction pulls it
  UNIQUE (kind, company)
);
CREATE INDEX IF NOT EXISTS feed_items_recent ON feed_items (removed_at, verified_at);

-- The weekly email. Sign-up is double opt-in: a confirmed_at is set only from the link in the confirmation email.
-- An unsubscribe sets unsubscribed_at and the address is never emailed again unless it signs up and confirms anew.
CREATE TABLE IF NOT EXISTS newsletter (
  email TEXT PRIMARY KEY,
  token TEXT NOT NULL UNIQUE,  -- for the confirm and unsubscribe links
  created_at INTEGER NOT NULL,
  confirmed_at INTEGER,
  unsubscribed_at INTEGER,
  last_sent_at INTEGER,
  paid INTEGER NOT NULL DEFAULT 0   -- 1 = gets the full email (a Stag Hunt Data subscriber); set by an admin
);

-- Stag Hunt Data subscribers see full feed items. Set by an admin when someone pays (Stripe is not wired to the database).
ALTER TABLE users ADD COLUMN data_access INTEGER NOT NULL DEFAULT 0;
