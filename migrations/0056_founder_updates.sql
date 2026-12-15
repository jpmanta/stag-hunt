-- Dec 14 (Jonathan: "Yes, build it", monthly founder updates after YC's investor updates): a note can be a monthly
-- update with three parts (what got better, the numbers, what would help), kept as JSON in fields. Plain notes
-- leave it empty.
ALTER TABLE app_updates ADD COLUMN fields TEXT;
