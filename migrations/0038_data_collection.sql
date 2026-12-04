-- Data collection (Dec 3, Jonathan: lock in the data collection). Cleaner facts on every deal and call, so the record
-- can be counted: stage, region and a fixed sector list on deals; an optional pass reason on a no; an optional investor
-- type and years investing on each account; and when the sharer was last asked how a deal turned out.
-- Collection only. Nothing here is shared or sold; consent and any export stay on the data-sale branch, whose
-- 0035 must drop these same lines before it runs.
ALTER TABLE deals ADD COLUMN stage TEXT;             -- idea | pre_seed | seed | series_a | later
ALTER TABLE deals ADD COLUMN region TEXT;            -- us_northeast | us_west | us_south | us_midwest | canada | latam | europe | africa | asia | oceania
ALTER TABLE deals ADD COLUMN sector_key TEXT;        -- from SECTORS in src/index.js; deals.sector keeps the free text
ALTER TABLE deals ADD COLUMN outcome_asked_at INTEGER;
ALTER TABLE scores ADD COLUMN pass_reason TEXT;      -- team | market | price | timing | not_my_area, on a no only
ALTER TABLE users ADD COLUMN investor_type TEXT;     -- angel | scout | vc | operator | family_office | other
ALTER TABLE users ADD COLUMN years_investing INTEGER;
