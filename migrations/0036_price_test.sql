-- Dec 3, 2026: the Stag Hunt Data price test on /data.
-- One row per page view or reservation, with the price shown. No emails, names or IP addresses:
-- a reservation's email goes to the admins by email only and is never stored here.
CREATE TABLE IF NOT EXISTS price_test (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  variant TEXT NOT NULL CHECK (variant IN ('25', '50')),
  event TEXT NOT NULL CHECK (event IN ('view', 'reserve')),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS price_test_variant ON price_test (variant, event);
