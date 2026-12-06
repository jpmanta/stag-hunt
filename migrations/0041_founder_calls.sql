-- Dec 6: founder calls. The member who took an application's call offers a few times; the founder picks
-- one on a private link, and Stag Hunt's Google calendar makes the event with a Meet link and invites both.
CREATE TABLE IF NOT EXISTS founder_calls (
  id             TEXT PRIMARY KEY,
  application_id TEXT NOT NULL,
  member_id      TEXT NOT NULL REFERENCES users(id),
  token          TEXT NOT NULL UNIQUE,            -- the founder's private link (/call/#<token>)
  slots          TEXT NOT NULL,                   -- JSON list of offered start times (unix seconds)
  minutes        INTEGER NOT NULL DEFAULT 30,
  member_tz      TEXT,                            -- the member's time zone, for their emails
  status         TEXT NOT NULL DEFAULT 'offered', -- offered | booking | booked | other_times | canceled | held
  starts_at      INTEGER,
  meet_url       TEXT,
  event_id       TEXT,
  founder_note   TEXT,                            -- "none of these work" note
  after_asked_at INTEGER,                         -- when the member was asked, after the call, to share it
  created_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS founder_calls_app ON founder_calls(application_id, created_at);
CREATE INDEX IF NOT EXISTS founder_calls_due ON founder_calls(status, starts_at);

-- The one Google account that owns the "Stag Hunt calls" calendar. The refresh token is encrypted with AUTH_SECRET.
CREATE TABLE IF NOT EXISTS calendar_link (
  id            INTEGER PRIMARY KEY CHECK (id = 1),
  email         TEXT,
  calendar_id   TEXT NOT NULL,
  refresh_box   TEXT NOT NULL,
  connected_by  TEXT,
  connected_at  INTEGER NOT NULL
);
