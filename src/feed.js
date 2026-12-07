// The live feed (Dec 7, 2026): deal flow picks and the week's hottest pre-seed and seed rounds, verified by the
// data QA agent. Anyone sees the teaser (company, one line, stage, kind, date). Stag Hunt Data subscribers and
// admins see everything. These are public startups from public sources, never deals members shared (I9).

export const FEED_STAGES = { pre_seed: "Pre-seed", seed: "Seed" };
export const FEED_DAYS = 30;          // the page shows the last 30 days
export const NEWSLETTER_DAYS = 7;     // the weekly email covers the last 7 days

// Who sees the full item
export const fullFeed = (me) => !!me && (me.role === "admin" || me.data_access === 1);

function sourceList(s) {
  try { const a = JSON.parse(s || "[]"); return Array.isArray(a) ? a.filter((x) => typeof x === "string" && /^https?:\/\//.test(x)).slice(0, 8) : []; }
  catch { return []; }
}

// One row as the page or email shows it. The teaser leaves out every field past the one line.
export function shapeItem(row, full) {
  const base = {
    id: row.id, kind: row.kind, company: row.company, one_liner: row.one_liner,
    stage: FEED_STAGES[row.stage] || null, verified_at: row.verified_at, announced_on: row.announced_on || null,
  };
  if (!full) return { ...base, locked: true };
  return {
    ...base, locked: false, amount: row.amount || null, lead: row.lead || null, region: row.region || null,
    url: /^https?:\/\//.test(row.url || "") ? row.url : null, founders: row.founders || null, why: row.why || null,
    best_fit: row.best_fit || null, unclear: row.unclear || null, sources: sourceList(row.sources),
  };
}

// Split into the two lists the page and email show: hottest rounds first, then picks
export function splitFeed(rows, full) {
  const items = rows.map((r) => shapeItem(r, full));
  return { rounds: items.filter((i) => i.kind === "round"), picks: items.filter((i) => i.kind === "pick") };
}
