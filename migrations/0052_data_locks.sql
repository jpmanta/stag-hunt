-- Dec 14, 2026: Stag Hunt Data "pay today to keep today's price". One row per paid first month.
-- Filled by the Stripe webhook. refunded_at is set when the payment is fully refunded.
CREATE TABLE IF NOT EXISTS data_locks (
  session_id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  tier TEXT NOT NULL,
  amount INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'usd',
  payment_intent TEXT,
  customer TEXT,
  livemode INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  refunded_at INTEGER
);
CREATE INDEX IF NOT EXISTS data_locks_pi ON data_locks (payment_intent);
