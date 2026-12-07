-- Dec 7 (Jonathan: "make the entire site translatable in every language"). Machine translations of public
-- page text, made once per language by Workers AI and reused. Only text that is on a public page is ever
-- stored here: no member, deal or visitor data. hash = sha256 of the English string.
CREATE TABLE IF NOT EXISTS translations (
  lang TEXT NOT NULL,
  hash TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (lang, hash)
);
