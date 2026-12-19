// Trust rules that keep a shared deal honest. Pure functions, so the tests can check them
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

// Verification: whether the member's own money is really in a deal they shared. The company says so,
// or the member shows proof that an admin checks. It says nothing about the company itself.
export const VERIFY_GRACE = 30 * 86400;            // deals shared before verification existed count this long
export const PROOF_KEEP = 14 * 86400;              // an unreviewed proof file is deleted after this
export const COMPANY_ASK_KEEP = 30 * 86400;        // an unanswered company request ends after this
export const PROOF_MAX_BYTES = 10 * 1024 * 1024;
export const PROOF_TYPES = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/heic": "heic" };

// Personal mailboxes can't speak for a company, even when the website is hosted on the same provider.
const PERSONAL_MAIL = new Set(["gmail.com", "googlemail.com", "yahoo.com", "outlook.com", "hotmail.com", "live.com", "icloud.com",
  "me.com", "mac.com", "aol.com", "proton.me", "protonmail.com", "gmx.com", "mail.com", "yandex.com", "zoho.com", "fastmail.com"]);

const hostOf = (website) => {
  try { return new URL(/^https?:\/\//i.test(website) ? website : "https://" + website).hostname.toLowerCase().replace(/^www\./, ""); }
  catch { return null; }
};

// A founder's email can confirm a deal only if it is on the company's own website domain:
// anna@acme.com for acme.com, and also for app.acme.com or the other way round.
export function companyEmailProblem(email, website) {
  const e = String(email || "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return "That doesn't look like an email address.";
  const site = hostOf(website);
  if (!site) return "Add the company's website to the deal first. The founder's email must be on it.";
  const mail = e.split("@")[1];
  if (PERSONAL_MAIL.has(mail)) return "Use the founder's work email, on the company's own domain, not a personal address.";
  const same = mail === site || mail.endsWith("." + site) || site.endsWith("." + mail);
  return same ? null : `The founder's email must be on the company's domain (${site}).`;
}

// Whether a deal counts toward plaques, the Swan List, the league and Data: verified, or shared before
// verification existed and still inside its grace window.
export const countsToward = (deal, t) => !!deal.verified_at || (deal.verify_by != null && deal.verify_by > t);
export const countsSql = (a = "d") => `(${a}.verified_at IS NOT NULL OR ${a}.verify_by > CAST(strftime('%s','now') AS INTEGER))`;

// The answers a founder can give on their link.
export const COMPANY_ANSWERS = { yes: "verified", no: "declined", not_yet: "not_yet" };

// Whose money it was. Only money a member put in themselves counts: in their own name, or through a company,
// trust or retirement account they own. Money pooled in a fund or SPV is other people's too.
export const INVESTED_AS = { self: "in their own name", own_entity: "through their own company, trust or retirement account" };
export function investedAsProblem(as, investor) {
  if (as === "fund") return "Money through a fund or SPV isn't only your own, so it can't be verified.";
  if (!Object.hasOwn(INVESTED_AS, as)) return "Say how you invested.";
  if (as === "own_entity" && !String(investor || "").trim()) return "Add the name of your company, trust or retirement account, as it appears on the company's records.";
  return null;
}

// A deal is verified once both checks pass: a founder confirmed the money arrived, and an admin checked proof of the transfer.
export const bothChecks = (deal) => !!deal.company_ok_at && !!deal.proof_ok_at;
