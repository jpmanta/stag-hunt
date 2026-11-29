-- Growth page (Nov 29): members Jonathan has written to a week after their first deal or call.
-- One row per member; deleting the account deletes the row.
CREATE TABLE checkins (
  member_id TEXT PRIMARY KEY REFERENCES users(id),
  done_at   INTEGER NOT NULL
);
