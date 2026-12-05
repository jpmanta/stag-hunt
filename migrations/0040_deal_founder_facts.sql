-- Deal founder facts (Dec 5, Jonathan: the Share a deal form should ask what the founder form asks).
-- Same answers as applications (0039): revenue band, technical founder, repeat founder, years in field, university.
ALTER TABLE deals ADD COLUMN revenue TEXT;            -- none | under_10k | 10k_100k | over_100k (REVENUE_BANDS)
ALTER TABLE deals ADD COLUMN technical INTEGER;       -- 1 = a founder is technical, 0 = no
ALTER TABLE deals ADD COLUMN repeat_founder INTEGER;  -- 1 = started a company before, 0 = no
ALTER TABLE deals ADD COLUMN years_in_field INTEGER;
ALTER TABLE deals ADD COLUMN school TEXT;
