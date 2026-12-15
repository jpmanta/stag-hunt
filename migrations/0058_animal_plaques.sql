-- Dec 15, 2026 (Jonathan): six plaques, each an animal. Hare $10M, Fox $50M, Boar $100M, Unicorn $1B,
-- Black Swan $10B, White Stag $100B. Before this, black_swan meant $100B and white_swan meant $10B.
-- Same amounts, new names: $100B (black_swan) becomes white_stag first, then $10B (white_swan) becomes black_swan.
UPDATE deals SET outcome = 'white_stag' WHERE outcome = 'black_swan';
UPDATE deals SET pending_outcome = 'white_stag' WHERE pending_outcome = 'black_swan';
UPDATE deals SET outcome = 'black_swan' WHERE outcome = 'white_swan';
UPDATE deals SET pending_outcome = 'black_swan' WHERE pending_outcome = 'white_swan';
