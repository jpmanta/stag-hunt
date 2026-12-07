-- Dec 7 (Jonathan: visitor stats that keep "no third-party analytics" true). Counts of visits to public pages, kept by
-- the site itself: day (UTC), page path, the referring site's host name and the visitor's country. No IP address, no
-- cookie, nothing that identifies a person. Rows older than 400 days are deleted by the nightly cleanup.
CREATE TABLE IF NOT EXISTS page_views (
  day TEXT NOT NULL,
  path TEXT NOT NULL,
  ref TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, path, ref, country)
);
