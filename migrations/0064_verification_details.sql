-- Verified now takes two checks: a founder confirms the money arrived (signed with their name and title), and an
-- admin checks proof of the transfer. Each check is kept on the deal; verified_at is set once both are in.
ALTER TABLE deal_verifications ADD COLUMN invested_as TEXT CHECK (invested_as IN ('self', 'own_entity'));
ALTER TABLE deal_verifications ADD COLUMN investor_name TEXT;   -- the name on the company's records
ALTER TABLE deal_verifications ADD COLUMN signer_name TEXT;     -- the founder who answered yes
ALTER TABLE deal_verifications ADD COLUMN signer_title TEXT;
ALTER TABLE deal_verifications ADD COLUMN not_insider INTEGER;  -- 1: the founder said the member doesn't work there and isn't family

ALTER TABLE deals ADD COLUMN company_ok_at INTEGER;
ALTER TABLE deals ADD COLUMN proof_ok_at INTEGER;
ALTER TABLE deals ADD COLUMN verified_as TEXT CHECK (verified_as IN ('self', 'own_entity'));

-- Deals verified under the one-check rule keep their first check and wait for the second.
UPDATE deals SET company_ok_at = verified_at WHERE verified_how = 'company';
UPDATE deals SET proof_ok_at = verified_at WHERE verified_how = 'proof';
UPDATE deals SET verified_at = NULL, verified_how = NULL WHERE verified_at IS NOT NULL;
