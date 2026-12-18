-- How I Run Stag Hunt, "A log of who saw what": every time a member opens a deal, one row is kept here.
-- Kept for one year, then deleted by cleanup() in src/index.js.
CREATE TABLE deal_views (
  id        INTEGER PRIMARY KEY,
  deal_id   TEXT NOT NULL,
  member_id TEXT NOT NULL,
  at        INTEGER NOT NULL
);
CREATE INDEX deal_views_deal ON deal_views (deal_id, at);
CREATE INDEX deal_views_at ON deal_views (at);
