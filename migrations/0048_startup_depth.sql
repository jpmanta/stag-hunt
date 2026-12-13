-- Dec 10, 2026 (Jonathan: "the cathedral first, then brick by brick"): deeper startup answers from /apply and the AI interview.
-- All optional, startup rounds only. Free text in the founder's words.
ALTER TABLE applications ADD COLUMN specific_knowledge TEXT;  -- what they know about the problem that most people don't, and where it came from
ALTER TABLE applications ADD COLUMN team TEXT;                -- co-founders, how long together, full-time or not
ALTER TABLE applications ADD COLUMN vision TEXT;              -- the cathedral: what it looks like in ten years if everything works
ALTER TABLE applications ADD COLUMN milestones TEXT;          -- the bricks after the next goal, with dates
ALTER TABLE applications ADD COLUMN biggest_risk TEXT;        -- what is most likely to kill it
ALTER TABLE applications ADD COLUMN burn TEXT;                -- monthly burn today
ALTER TABLE applications ADD COLUMN raised_so_far TEXT;       -- money raised to date, and from whom
ALTER TABLE applications ADD COLUMN round_buys TEXT;          -- which milestone this round reaches, and months of runway
ALTER TABLE applications ADD COLUMN price_reason TEXT;        -- why this price; what must be true at the next round
ALTER TABLE applications ADD COLUMN committed TEXT;           -- who has committed to this round so far
