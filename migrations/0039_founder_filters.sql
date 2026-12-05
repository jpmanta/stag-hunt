-- Founder filters (Dec 5, Jonathan: members browse applications by sector folder and filter like a VC screens).
-- New questions on /apply. All optional at the database level; the form asks for all but school.
ALTER TABLE applications ADD COLUMN stage TEXT;            -- idea | pre_seed | seed | series_a | later (STAGES)
ALTER TABLE applications ADD COLUMN region TEXT;           -- REGIONS keys
ALTER TABLE applications ADD COLUMN revenue TEXT;          -- none | under_10k | 10k_100k | over_100k (monthly)
ALTER TABLE applications ADD COLUMN technical INTEGER;     -- 1 = a founder is technical, 0 = no
ALTER TABLE applications ADD COLUMN repeat_founder INTEGER;-- 1 = started a company before, 0 = no
ALTER TABLE applications ADD COLUMN years_in_field INTEGER;
ALTER TABLE applications ADD COLUMN school TEXT;
