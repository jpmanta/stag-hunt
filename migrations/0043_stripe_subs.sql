-- Dec 7: Stag Hunt Weekly subscriptions from Stripe. The webhook maps each Stripe subscription to an email
-- so a cancellation can turn the full newsletter off again.
CREATE TABLE IF NOT EXISTS stripe_subs (
  subscription_id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  ended_at INTEGER
);
