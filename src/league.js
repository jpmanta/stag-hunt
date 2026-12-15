// Hunt league and season awards (Dec 8, 2026; Jonathan: hunts against each other, team chess ratings, awards each season).
// Pure functions, so the tests can check them without a database.
//
// How hunts play: hunts never call the same deal, so they play board by board, like a chess team match.
// A season's match between two hunts pairs every deal of one whose outcome became known that season with every
// such deal of the other. The better outcome wins the board; the same outcome is a draw. The match score moves
// both hunts' Elo ratings once, at the season's end (all matches in a season use the ratings from before it).
// A season belongs to the year an outcome was confirmed, so a later confirmation never rewrites a past season.
//
// Awards are honors only: a mark on the page. No prizes and no money (claude/stag-list.md).
import { rate, START, K } from "./rating.js";
import { seasonStart, isUnicornPlus, RANK_AT } from "./game.js";

export const RANK = { white_stag: 9, black_swan: 8, unicorn: 7, boar: 6, fox: 5, hare: 4, breakout: 3, on_track: 2, struggling: 1, dead: 0 };
export const CALLS_FOR_AWARD = 3;   // calls with an outcome in the season before a member can win Caller of the Season
const expected = (a, b) => 1 / (1 + 10 ** ((b - a) / 400));
const yearOf = (t) => seasonStart(t).year;
const yearStart = (y) => Math.floor(Date.UTC(y, 0, 1, 5) / 1000);

// One match: every board between two lists of outcomes. Returns { w, d, l } from a's side.
export function match(aOutcomes, bOutcomes) {
  let w = 0, d = 0, l = 0;
  for (const a of aOutcomes) for (const b of bOutcomes) {
    const x = RANK[a] - RANK[b];
    if (x > 0) w++; else if (x < 0) l++; else d++;
  }
  return { w, d, l };
}

// deals: [{ id, hunt, poster, outcome, at }] with a confirmed outcome (at = when it was confirmed).
// calls: [{ deal, member, yes, outcome, at }] as for rate().
export function league({ deals, calls = [], now }) {
  const current = yearOf(now);
  const bySeason = new Map();   // year -> Map hunt -> [deal]
  for (const d of deals) {
    if (!d.outcome || !d.hunt || !(d.outcome in RANK)) continue;
    const y = yearOf(d.at ?? 0);
    if (!bySeason.has(y)) bySeason.set(y, new Map());
    const s = bySeason.get(y);
    (s.get(d.hunt) || s.set(d.hunt, []).get(d.hunt)).push(d);
  }
  const hunts = new Map();
  const get = (h) => { if (!hunts.has(h)) hunts.set(h, { rating: START, n: 0, w: 0, d: 0, l: 0, season: 0, season_n: 0, wins: [] }); return hunts.get(h); };
  const matches = [], awards = [];
  for (const y of [...bySeason.keys()].sort((a, b) => a - b)) {
    const s = bySeason.get(y);
    const ids = [...s.keys()].sort();
    for (const h of ids) { const x = get(h); x.n += s.get(h).length; if (y === current) x.season_n += s.get(h).length; }
    const before = new Map(ids.map((h) => [h, get(h).rating]));
    const delta = new Map(ids.map((h) => [h, 0]));
    const points = new Map(ids.map((h) => [h, 0]));
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const a = ids[i], b = ids[j];
      const r = match(s.get(a).map((d) => d.outcome), s.get(b).map((d) => d.outcome));
      const boards = r.w + r.d + r.l;
      const score = (r.w + r.d / 2) / boards;
      const gain = K * (score - expected(before.get(a), before.get(b)));
      delta.set(a, delta.get(a) + gain); delta.set(b, delta.get(b) - gain);
      points.set(a, points.get(a) + score); points.set(b, points.get(b) + 1 - score);
      const res = score > 0.5 ? "a" : score < 0.5 ? "b" : "draw";
      const A = get(a), B = get(b);
      if (res === "a") { A.w++; B.l++; } else if (res === "b") { A.l++; B.w++; } else { A.d++; B.d++; }
      matches.push({ season: y, a, b, ...r, winner: res === "draw" ? null : res === "a" ? a : b, a_deals: s.get(a).map((d) => d.id), b_deals: s.get(b).map((d) => d.id) });
    }
    for (const h of ids) { get(h).rating += delta.get(h); if (y === current) get(h).season = delta.get(h); }
    // Hunt of the Season: most match points; ties go to the bigger rating gain. Needs at least one match.
    if (ids.length >= 2) {
      const best = [...ids].sort((a, b) => points.get(b) - points.get(a) || delta.get(b) - delta.get(a))[0];
      awards.push({ season: y, final: y < current, award: "Hunt of the Season", hunt: best });
      if (y < current) get(best).wins.push(y);
    }
    // Stag of the Season: whoever shared a deal that became a unicorn this season.
    for (const h of ids) for (const d of s.get(h)) if (isUnicornPlus(d.outcome)) awards.push({ season: y, final: y < current, award: "Stag of the Season", member: d.poster, hunt: h, deal: d.id });
  }
  // Caller of the Season: the biggest call-rating gain from outcomes known that season, with enough calls.
  const seasons = new Set([...bySeason.keys(), ...calls.filter((c) => c.outcome).map((c) => yearOf(c.at ?? 0))]);
  for (const y of [...seasons].sort((a, b) => a - b)) {
    const end = rate(calls.filter((c) => (c.at ?? 0) < yearStart(y + 1)));
    const start = rate(calls.filter((c) => (c.at ?? 0) < yearStart(y)));
    let best = null;
    for (const [m, r] of end) {
      const b = start.get(m), gain = r.rating - (b ? b.rating : START), n = r.n - (b ? b.n : 0);
      if (n >= CALLS_FOR_AWARD && gain > 0 && (!best || gain > best.gain)) best = { m, gain };
    }
    if (best) awards.push({ season: y, final: y < current, award: "Caller of the Season", member: best.m, gain: best.gain });
  }
  for (const x of hunts.values()) { x.rating = Math.round(x.rating); x.season = Math.round(x.season); x.ranked = x.n >= RANK_AT; }
  awards.sort((a, b) => b.season - a.season);
  return { season: current, hunts, matches: matches.reverse(), awards };
}
