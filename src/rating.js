// Call rating (Nov 29): a chess-style (Elo) rating of each member's yes/no calls, built only from deals
// with a confirmed outcome. Pure functions, so the tests can check them without a database.
// The Members list shows it only while env.RATINGS = "on" (on since Dec 8, 2026). See lawyer question 12.
//
// How it moves: on each deal, every pair of members who called it differently plays one game.
// The one whose call matched the outcome wins. Beating a higher-rated member earns more.
// Members who made the same call don't play each other, so agreeing never costs anyone points.
// Nobody rates the deal they brought, so the bringer never plays.

export const START = 1200;
export const K = 32;
export const NEW_UNDER = 10; // marked "new" until this many calls with an outcome (framework I11: show n)
export const GOOD = ["white_stag", "black_swan", "unicorn", "boar", "fox", "hare", "breakout", "on_track"];   // Dec 15: the six plaque tiers, best first
export const GOOD_SQL = "(" + GOOD.map((o) => `'${o}'`).join(",") + ")";

const expected = (a, b) => 1 / (1 + 10 ** ((b - a) / 400));

// calls: [{ deal, member, yes, outcome, at }] where `at` orders deals by when their outcome was confirmed.
// Returns Map member -> { rating, n } with n = calls on deals with an outcome.
export function rate(calls) {
  const byDeal = new Map();
  for (const c of calls) {
    if (!c.outcome) continue;
    if (!byDeal.has(c.deal)) byDeal.set(c.deal, { at: c.at ?? 0, deal: c.deal, calls: [] });
    byDeal.get(c.deal).calls.push(c);
  }
  const deals = [...byDeal.values()].sort((a, b) => a.at - b.at || String(a.deal).localeCompare(String(b.deal)));
  const out = new Map();
  const get = (m) => { if (!out.has(m)) out.set(m, { rating: START, n: 0 }); return out.get(m); };
  for (const d of deals) {
    const good = GOOD.includes(d.calls[0].outcome);
    const right = [], wrong = [];
    for (const c of d.calls) { get(c.member).n++; ((!!c.yes) === good ? right : wrong).push(c.member); }
    // All games on one deal use the ratings from before it, so the order of members doesn't matter.
    const before = new Map([...right, ...wrong].map((m) => [m, get(m).rating]));
    const delta = new Map();
    for (const w of right) for (const l of wrong) {
      const gain = K * (1 - expected(before.get(w), before.get(l)));
      delta.set(w, (delta.get(w) || 0) + gain);
      delta.set(l, (delta.get(l) || 0) - gain);
    }
    for (const [m, x] of delta) get(m).rating += x;
  }
  for (const v of out.values()) v.rating = Math.round(v.rating);
  return out;
}
