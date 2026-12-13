-- Dec 11, 2026 (Jonathan): hunts are groups people choose. Nobody is put in one by default, so the
-- "Founding hunt" every account was dropped into goes away. Everyone is still listed under Hunters
-- on the Hunts page, which is a list, not a group, and sees no deals.
-- Removed only if no deal calls it home (it had none on Dec 11).
DELETE FROM hunt_invites WHERE hunt = '00000000-0000-4000-8000-000000000001'
  AND NOT EXISTS (SELECT 1 FROM deals WHERE home_hunt = '00000000-0000-4000-8000-000000000001');
DELETE FROM memberships WHERE hunt = '00000000-0000-4000-8000-000000000001'
  AND NOT EXISTS (SELECT 1 FROM deals WHERE home_hunt = '00000000-0000-4000-8000-000000000001');
DELETE FROM hunts WHERE id = '00000000-0000-4000-8000-000000000001'
  AND NOT EXISTS (SELECT 1 FROM deals WHERE home_hunt = '00000000-0000-4000-8000-000000000001');
