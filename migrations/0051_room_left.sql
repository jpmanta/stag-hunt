-- Dec 11, 2026 (from Jonathan's call with an angel group lead: "there may not be room"): how much of the round is
-- still open to the group, in the sharer's words ("$200K", "Full"). Not sealed: it changes as the round fills.
ALTER TABLE deals ADD COLUMN room_left TEXT;
