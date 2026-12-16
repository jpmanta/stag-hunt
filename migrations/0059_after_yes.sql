-- What happens after a yes. A member who said yes without having met the founders can say later
-- whether they went on to meet them. Whether they invested is already in investments.
CREATE TABLE IF NOT EXISTS after_yes (
  deal_id    TEXT NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  member_id  TEXT NOT NULL REFERENCES users(id),
  met        INTEGER NOT NULL CHECK (met IN (0, 1)),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (deal_id, member_id)
);
