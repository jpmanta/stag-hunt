-- Made-up members for testing on your own computer only. Never run this with --remote.
--   npx wrangler d1 migrations apply staghunt-auth --local
--   npx wrangler d1 execute staghunt-auth --local --file scripts/seed-local-test.sql
-- Sign in by setting the cookie sh_session to testtoken-sam, testtoken-ada or testtoken-ben.
INSERT OR IGNORE INTO hunts (id, name, created_at) VALUES ('7e570000-0000-4000-8000-000000000001', 'The Tuesday table', 1790000000);
INSERT OR IGNORE INTO users (id, email, name, role, status, created_at, accredited, statement_at, terms_accepted_at) VALUES
  ('5a3e7e57-0000-4000-8000-000000000001', 'sam@example.com', 'Sam Sample', 'member', 'active', 1790000000, 'income', 1790000000, 1790000000),
  ('5a3e7e57-0000-4000-8000-000000000002', 'ada@example.com', 'Ada Example', 'member', 'active', 1790000000, 'income', 1790000000, 1790000000),
  ('5a3e7e57-0000-4000-8000-000000000003', 'ben@example.com', 'Ben Test', 'member', 'active', 1790000000, 'income', 1790000000, 1790000000);
INSERT OR IGNORE INTO memberships (person, hunt, role, joined_at) VALUES
  ('5a3e7e57-0000-4000-8000-000000000001', '7e570000-0000-4000-8000-000000000001', 'member', 1790000000),
  ('5a3e7e57-0000-4000-8000-000000000002', '7e570000-0000-4000-8000-000000000001', 'member', 1790000000),
  ('5a3e7e57-0000-4000-8000-000000000003', '7e570000-0000-4000-8000-000000000001', 'member', 1790000000);
INSERT OR IGNORE INTO sessions (token_hash, user_id, created_at, expires_at) VALUES
  ('a680efca337a8eda4eeb9fb660494652455a4f440930688771445381a17954a8', '5a3e7e57-0000-4000-8000-000000000001', 1790000000, 1900000000),
  ('01cc950af09a007568adfc970abdf7c160b40b8e60e3f89b28d86cbb2c0d0c8f', '5a3e7e57-0000-4000-8000-000000000002', 1790000000, 1900000000),
  ('c315fb30af90ad5dba11103f89ba888040b388be69329e1cbb65e0c211738ef3', '5a3e7e57-0000-4000-8000-000000000003', 1790000000, 1900000000);
