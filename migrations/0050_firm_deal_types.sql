-- Dec 11, 2026 (Jonathan: "my venture only does startups"): what each firm link invests in, so the AI interviewer
-- skips the "what are you raising for?" question. Comma list of DEAL_KINDS keys (src/firms.js); NULL = any private raise.
ALTER TABLE firm_links ADD COLUMN deal_types TEXT;
