-- Dec 3, 2026: the Stag Hunt Data price test moves from $25 / $50 to $50 / $100 (Kevin Hale: startups undercharge).
-- A new table so the first test's rows stay as they were. Same rules: counts only, no emails, names or IP addresses.
CREATE TABLE IF NOT EXISTS price_test_2 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  variant TEXT NOT NULL CHECK (variant IN ('50', '100')),
  event TEXT NOT NULL CHECK (event IN ('view', 'reserve')),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS price_test_2_variant ON price_test_2 (variant, event);
