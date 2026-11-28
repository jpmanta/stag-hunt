// Trust rules that keep a shared deal honest (Nov 28). Pure functions, so the tests can check them
// without a database. Used by src/index.js.

// The statement every sharer makes before a deal goes out. Changing these words means a new version.
export const INVESTING = {
  version: "2026-11-28",
  text: "I am investing my own money in this round, or I have already.",
};

// The facts a record depends on. They are sealed the moment a deal is shared; changing one later is
// allowed, to fix a mistake, but every change is kept and shown on the deal.
export const SEALED_FIELDS = ["company", "website", "round_type", "raise_amount", "valuation_cap", "discount", "min_tier"];
export const FIELD_LABELS = {
  company: "Company", website: "Website", round_type: "Round", raise_amount: "Raising",
  valuation_cap: "Valuation cap", discount: "Discount", min_tier: "Smallest check",
};

const norm = (v) => (v === undefined || v === null || v === "" ? null : String(v));

// The snapshot, as one fixed string: same deal, same bytes, same hash.
export function sealBody(deal) {
  const fields = {};
  for (const k of SEALED_FIELDS) fields[k] = norm(deal[k]);
  return JSON.stringify({
    deal: deal.id,
    by: deal.poster_id,
    shared_at: deal.created_at,
    investing: { at: deal.investing_at, version: INVESTING.version, text: INVESTING.text },
    fields,
  });
}

// Which sealed facts an edit would change. Fields the edit leaves out are not changes.
export function sealedChanges(before, after) {
  const out = [];
  for (const k of SEALED_FIELDS) {
    if (!(k in after)) continue;
    const a = norm(before[k]), b = norm(after[k]);
    if (a !== b) out.push({ field: k, before: a, after: b });
  }
  return out;
}

// Contact the sharer: who may answer a request, and what an answer may be.
// Returns a reason it can't be answered, or null when it can.
export function answerProblem(intro, deal, me, accept) {
  if (!intro) return "There's no request from that member on this deal.";
  if (deal.poster_id !== me.id) return "Only the member who shared the deal can answer.";
  if (accept !== true && accept !== false) return "Accept or decline.";
  if (intro.status !== "waiting") return "You've already answered this request.";
  return null;
}
