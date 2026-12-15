// The Stag List and the game around it (Dec 8, 2026; Jonathan: "gamify this as much as possible").
// Spec: Stag Hunt project doc claude/stag-list.md. Pure functions, so the tests can check them without a database.
//
// Rules that keep it honest:
// - Everything comes from sealed deals, locked calls and confirmed outcomes (I2, I12, I17), so nobody can game it.
// - It ranks judgment, never volume: hit rate with the number of deals beside it (I11).
// - Nobody is ranked until they have RANK_AT known outcomes; below that it says so.
// - No prizes, no money, nothing random. Members only, inside their hunts (I20). Jonathan is ranked like anyone.
import { rate, GOOD, NEW_UNDER, START } from "./rating.js";

export const STAG = "unicorn";             // a company worth $1B or more, with a public source
// Dec 13 (Jonathan): milestone awards, like YouTube play buttons. Dec 15 (Jonathan): six plaques, each an animal from
// hunting history or legend, rarer as the company gets bigger. The valuation is from a priced round or a sale, with a
// public source, reached after the deal was shared. Honors only, never money.
export const SWANS = { hare: "Hare", fox: "Fox", boar: "Boar", unicorn: "Unicorn", black_swan: "Black Swan", white_stag: "White Stag" };
export const AMOUNTS = { hare: "$10M", fox: "$50M", boar: "$100M", unicorn: "$1B", black_swan: "$10B", white_stag: "$100B" };
export const isStag = (o) => Object.hasOwn(SWANS, o);      // any plaque
export const isUnicornPlus = (o) => ["unicorn", "black_swan", "white_stag"].includes(o);   // $1B or more
export const RANK_AT = NEW_UNDER;          // known outcomes before a member or hunt is ranked
// Titles on the call rating, like chess. Only once a member has RANK_AT calls with an outcome. Names and lines are easy to change.
export const TITLES = [[1800, "Grandmaster"], [1600, "Master"], [1400, "Expert"]];
export const EARLY = ["idea", "pre_seed"];  // "earliest" feat: shared at this stage and it reached $1B or more

export const good = (o) => GOOD.includes(o);
export const titleFor = (rating, n) => (n < RANK_AT || rating == null ? null : (TITLES.find(([at]) => rating >= at) || [])[1] || null);

// The first day of the Hunting Season that `t` (unix seconds) falls in. One year is one season (claude/hunting-season.md).
export function seasonStart(t) {
  const y = Number(new Date(t * 1000).toLocaleString("en-US", { year: "numeric", timeZone: "America/New_York" }));
  return { year: y, start: Math.floor(Date.UTC(y, 0, 1, 5) / 1000) };   // midnight Jan 1, Eastern
}

// calls: [{ deal, member, yes, outcome, at }] on deals with a confirmed outcome, bringer left out (same as rate()).
// deals: [{ id, poster, hunt, outcome, at, stage }] deals with a confirmed outcome.
// Returns per member: rating, n, title, season change, what they shared, feats; per hunt: its record; and head-to-head.
export function play({ calls, deals, now }) {
  const { year, start } = seasonStart(now);
  const all = rate(calls);
  const before = rate(calls.filter((c) => (c.at ?? 0) < start));
  const members = new Map();
  const get = (m) => {
    if (!members.has(m)) members.set(m, { rating: null, n: 0, title: null, season: 0, season_n: 0, shared: 0, shared_good: 0, stags: 0, first: [], contrarian: 0, earliest: 0 });
    return members.get(m);
  };
  for (const [m, r] of all) {
    const x = get(m); x.rating = r.rating; x.n = r.n; x.title = titleFor(r.rating, r.n);
    const b = before.get(m);
    x.season = r.rating - (b ? b.rating : START);
    x.season_n = r.n - (b ? b.n : 0);
  }
  // What each member shared, and the stags they called first: the sharer owns the call, nobody else.
  const hunts = new Map();
  for (const d of deals) {
    if (!d.outcome) continue;
    const x = get(d.poster); x.shared++;
    if (good(d.outcome)) x.shared_good++;
    if (isStag(d.outcome)) { x.stags++; x.first.push(d.id); if (EARLY.includes(d.stage) && isUnicornPlus(d.outcome)) x.earliest++; }
    if (d.hunt) {
      if (!hunts.has(d.hunt)) hunts.set(d.hunt, { n: 0, good: 0, stags: 0 });
      const h = hunts.get(d.hunt); h.n++; if (good(d.outcome)) h.good++; if (isStag(d.outcome)) h.stags++;
    }
  }
  // Contrarian: a yes when most of the others said no (at least two others called), and it went well.
  const byDeal = new Map();
  for (const c of calls) { if (!c.outcome) continue; (byDeal.get(c.deal) || byDeal.set(c.deal, []).get(c.deal)).push(c); }
  const h2h = new Map();   // "a|b" -> wins of a over b
  for (const cs of byDeal.values()) {
    const ok = good(cs[0].outcome);
    for (const c of cs) {
      const others = cs.filter((o) => o.member !== c.member);
      if (c.yes && ok && others.length >= 2 && others.filter((o) => !o.yes).length * 2 > others.length) get(c.member).contrarian++;
      for (const o of others) if (!!c.yes === ok && !!o.yes !== ok) { const k = c.member + "|" + o.member; h2h.set(k, (h2h.get(k) || 0) + 1); }
    }
  }
  return { year, members, hunts, h2h };
}

// One member against everyone they've disagreed with on a deal with an outcome: [{ member, won, lost }]
export function headToHead(h2h, me) {
  const out = new Map();
  for (const [k, n] of h2h) {
    const [a, b] = k.split("|");
    if (a === me) (out.get(b) || out.set(b, { member: b, won: 0, lost: 0 }).get(b)).won += n;
    if (b === me) (out.get(a) || out.set(a, { member: a, won: 0, lost: 0 }).get(a)).lost += n;
  }
  return [...out.values()].sort((x, y) => (y.won + y.lost) - (x.won + x.lost));
}

// Order for the Stag List: ranked people first (hit rate, then stags, then more deals), then everyone else.
export function stagOrder(a, b) {
  const ra = a.shared >= RANK_AT, rb = b.shared >= RANK_AT;
  if (ra !== rb) return ra ? -1 : 1;
  const ha = a.shared ? a.shared_good / a.shared : 0, hb = b.shared ? b.shared_good / b.shared : 0;
  return ra ? hb - ha || b.stags - a.stags || b.shared - a.shared : b.stags - a.stags || b.shared - a.shared;
}

// Sharing streaks (Dec 8). Positive only: no broken streaks or losses are ever shown.
// monthOf: "YYYY-MM" in Eastern time for unix seconds `t`.
export function monthOf(t) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { year: "numeric", month: "2-digit", timeZone: "America/New_York" })
    .formatToParts(new Date(t * 1000)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}`;
}
const monthIndex = (ym) => { const [y, m] = ym.split("-").map(Number); return y * 12 + m - 1; };

// times: unix seconds of each deal a member shared. Returns months in a row with at least one deal.
// The current streak still stands while this month has no deal yet but last month did.
export function streaks(times, now) {
  const have = new Set(times.map((t) => monthIndex(monthOf(t))));
  let best = 0, run = 0, prev = null;
  for (const i of [...have].sort((a, b) => a - b)) { run = prev === i - 1 ? run + 1 : 1; best = Math.max(best, run); prev = i; }
  const cur = monthIndex(monthOf(now));
  const from = have.has(cur) ? cur : have.has(cur - 1) ? cur - 1 : null;
  let current = 0;
  if (from != null) for (let i = from; have.has(i); i--) current++;
  return { current, best, this_month: have.has(cur) };
}

// The season goal: one deal a month each, for everyone in your hunts. Counts only, no names.
export const goalFor = (members) => 12 * Math.max(1, members);
