-- Dec 14 (Jonathan: "Co-founders first", after YC's application asks for every founder): a founder can add
-- co-founders to an application by email. A co-founder sees and updates it from My applications once they
-- confirm their email; members see only the names of co-founders who have confirmed (joined_at).
CREATE TABLE IF NOT EXISTS app_founders (
  application_id TEXT NOT NULL,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  added_by TEXT NOT NULL,
  added_at INTEGER NOT NULL,
  joined_at INTEGER,
  PRIMARY KEY (application_id, email)
);
CREATE INDEX IF NOT EXISTS app_founders_email ON app_founders(email);
