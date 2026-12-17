-- How many applications a firm's link takes each month. NULL is the free plan (25, src/firms.js FREE_MONTHLY).
-- An admin sets a higher number for a Growth firm; 0 means no limit.
ALTER TABLE firm_links ADD COLUMN monthly_limit INTEGER;
