-- Get help by voice (public/report.js): a signed-in member talks to the help agent instead of typing.
-- No transcript is kept here; it stays at ElevenLabs for 7 days and goes to the admins by email when sent.
-- Each row is one call: who started it, its length and cost (for the monthly cap), and a hashed IP for limits.
-- cost_usd holds the most a call can cost until the real cost is known.
CREATE TABLE IF NOT EXISTS help_calls (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL,
  conversation_id TEXT UNIQUE,
  ip_hash         TEXT,
  duration_secs   INTEGER,
  cost_usd        REAL NOT NULL,
  cost_credits    INTEGER,
  created_at      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS help_calls_created ON help_calls(created_at);
