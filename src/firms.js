// Firm links. A venture fund or family office gets its own link, staghunts.com/f/<slug>.
// Founders apply there exactly as at /apply. If the founder ticks the box to send it to the firm, the application
// goes to the firm's webhook (any CRM, through Zapier, Make or their own code) and to the firm's inbox by email.
// Nothing else is ever sent: no member deals, no member data, nothing the founder didn't type (I19, I6).
// A firm link works only after an admin approves it, so nobody can pose as a real firm to collect founders' details.

export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
const RESERVED = new Set(["admin", "api", "apply", "app", "staghunt", "staghunts", "stag-hunt", "login", "pricing", "help", "support", "test"]);

// "Acme Ventures" -> "acme-ventures"
export function slugify(s) {
  return String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
}

// Returns an error message, or null if the slug can be used.
export function checkSlug(slug) {
  if (!slug || !SLUG_RE.test(slug)) return "Use 1 to 40 lowercase letters, numbers or dashes for the link.";
  if (RESERVED.has(slug)) return "That link is taken. Try another.";
  return null;
}

// The firm's webhook: https only, a public host, never this site. Returns { url, host } or { error }.
export function checkWebhook(v) {
  const s = String(v || "").trim();
  if (!s) return { url: null, host: null };
  let u;
  try { u = new URL(s); } catch { return { error: "That webhook isn't a valid web address." }; }
  if (u.protocol !== "https:") return { error: "The webhook must start with https://" };
  if (u.username || u.password) return { error: "Leave the user name and password out of the webhook address." };
  const h = u.hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal") || /^[\d.]+$/.test(h) || h.includes(":") || !h.includes("."))
    return { error: "The webhook must be a public web address." };
  if (h === "staghunts.com" || h.endsWith(".staghunts.com")) return { error: "The webhook can't point back at Stag Hunt." };
  if (s.length > 500) return { error: "That webhook address is too long." };
  return { url: u.toString(), host: h };
}

const domainOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return null; } };
const isLinkedIn = (url) => !!url && /(^|\.)linkedin\.com$/i.test(domainOf(url) || "");

// What a firm's webhook receives for one application. Flat names on purpose: Zapier and Make map them straight
// onto CRM fields. Only what the founder typed into the form, plus when and through which link.
export function firmPayload(app, firm, sentAt) {
  const name = String(app.founder_name || "").trim();
  const sp = name.lastIndexOf(" ");
  return {
    event: "application",
    sent_at: new Date(sentAt * 1000).toISOString(),
    firm_name: firm.name, firm_link: `https://staghunts.com/f/${firm.slug}`,
    application_id: app.id,
    founder_name: name, founder_first_name: sp > 0 ? name.slice(0, sp) : name, founder_last_name: sp > 0 ? name.slice(sp + 1) : "",
    founder_email: app.founder_email, founder_linkedin: isLinkedIn(app.founder_link) ? app.founder_link : null,
    founder_link: app.founder_link || null,
    company_name: app.company, company_website: app.website || null, company_domain: app.website ? domainOf(app.website) : null,
    one_liner: app.one_liner, sector: app.sector || null, stage: app.stage || null, region: app.region || null, revenue: app.revenue || null,
    round_type: app.round_type || null, raise_amount: app.raise_amount || null, valuation_cap: app.valuation_cap || null,
    min_check: app.min_check || null, deadline: app.deadline || null, accredited_only: !!app.accredited_only,
    deck_url: app.deck_url || null, video_url: app.video_url || null,
    why_you: app.why_you || null, why_now: app.why_now || null, customers: app.customers || null, traction: app.traction || null,
    acquisition: app.acquisition || null, competition: app.competition || null, end_state: app.end_state || null,
    flywheel: app.flywheel || null, next_goal: app.next_goal || null, blocker: app.blocker || null,
    technical_founder: app.technical == null ? null : !!app.technical, repeat_founder: app.repeat_founder == null ? null : !!app.repeat_founder,
    years_in_field: app.years_in_field ?? null, school: app.school || null,
    founder_consented_at: app.firm_consent_at ? new Date(app.firm_consent_at * 1000).toISOString() : null,
  };
}

// A made-up application, for the firm's "Send a test" button.
export const SAMPLE_APP = {
  id: "00000000-0000-4000-8000-000000000000", founder_name: "Sample Founder", founder_email: "founder@example.com",
  founder_link: "https://www.linkedin.com/in/sample", company: "Sample Robotics (test)", website: "https://example.com/",
  one_liner: "A test application from Stag Hunt, so you can map fields in your CRM.", sector: "Hardware and robotics",
  stage: "seed", region: "us_northeast", revenue: "under_10k", round_type: "SAFE", raise_amount: "$1.5M", valuation_cap: "$12M post",
  min_check: "$5,000", deadline: "Rolling", accredited_only: 0, deck_url: null, video_url: "https://example.com/video",
  why_you: "Test", why_now: "Test", customers: "Test", traction: "Test", acquisition: "Test", competition: "Test",
  end_state: "Test", flywheel: "Test", next_goal: "Test", blocker: "Test", technical: 1, repeat_founder: 0, years_in_field: 6, school: null,
};

// Sends one payload. fetchFn is passed in so tests don't touch the network. Never throws; returns a short status.
export async function postToWebhook(fetchFn, url, payload, timeoutMs = 10000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetchFn(url, { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "StagHunt-FirmLink/1" },
      body: JSON.stringify(payload), signal: ctl.signal, redirect: "manual" });
    return r.status >= 200 && r.status < 300 ? { ok: true, status: `sent (${r.status})` } : { ok: false, status: `refused (${r.status})` };
  } catch (e) {
    return { ok: false, status: e && e.name === "AbortError" ? "timed out" : "could not connect" };
  } finally { clearTimeout(t); }
}

// What a firm invests in. The firm ticks these on its link;
// none ticked means any private raise. The /apply "kind" values, in the form's order.
export const DEAL_KINDS = { startup: "startups", "Private equity": "private equity", "Real estate": "real estate", "Private credit": "private credit", Other: "funds and other raises" };
const DEAL_ASK = { startup: "a startup", "Private equity": "a private equity deal", "Real estate": "a real estate deal", "Private credit": "private credit", Other: "a fund or something else" };
// Stored as a comma list of DEAL_KINDS keys, or null for all.
export function cleanDealTypes(v) {
  const list = (Array.isArray(v) ? v : String(v || "").split(",")).map((x) => String(x).trim()).filter((x) => Object.hasOwn(DEAL_KINDS, x));
  const uniq = Object.keys(DEAL_KINDS).filter((k) => list.includes(k));
  return uniq.length && uniq.length < Object.keys(DEAL_KINDS).length ? uniq.join(",") : null;
}
// What the AI interviewer is told for one interview. Without a firm, the /apply defaults (same as the agent's placeholders).
export function interviewVars(firm) {
  // Prior: a short summary of the founder's last application when they apply again, else "none".
  if (!firm) return { firm_name: "none", firm_focus: "any private raise", firm_for: "", opener: "What are you raising money for?", prior: "none" };
  const kinds = firm.deal_types ? firm.deal_types.split(",").filter((k) => Object.hasOwn(DEAL_KINDS, k)) : [];
  const name = String(firm.name).replace(/[{}<>\n\r]/g, " ").trim().slice(0, 80);
  const focus = kinds.length ? kinds.map((k) => DEAL_KINDS[k]).join(", ").replace(/, ([^,]*)$/, " and $1") + " only" : "any private raise";
  // Several kinds: ask only among the firm's own ("Is it a startup or a real estate deal?").
  const opener = kinds.length === 1 && kinds[0] === "startup" ? "What are you building?"
    : kinds.length === 1 ? "Tell me about what you're raising for."
    : kinds.length ? "Is it " + kinds.map((k) => DEAL_ASK[k]).join(", ").replace(/, ([^,]*)$/, " or $1") + "?" : "What are you raising money for?";
  return { firm_name: name, firm_focus: focus, firm_for: ` for ${name}`, opener, prior: "none" };
}

// What the interviewer knows about a founder's last application. Plain words only: braces and markup are dropped.
export const speakable = (t) => String(t || "").replace(/[{}<>\n\r]+/g, " ").replace(/\s+/g, " ").trim();
export function priorSummary(a) {
  const parts = [["Company", a.company], ["What it does", a.one_liner], ["Raising", [a.round_type, a.raise_amount, a.valuation_cap].filter(Boolean).join(", ")],
    ["Customers", a.customers], ["Numbers", a.traction], ["Next goal", a.next_goal], ["Blocking it", a.blocker], ["Team", a.team]];
  return parts.filter(([, v]) => v).map(([k, v]) => `${k}: ${speakable(v).slice(0, 220).replace(/[.\s]+$/, "")}`).join(". ").slice(0, 1400);
}

export const againOpener = (a) => `Welcome back. Last time you told us about ${speakable(a.company)}. What's changed since then?`;

// The free plan: 25 applications a month through a firm's link, counted from the 1st (UTC). Growth firms get a
// higher number set by an admin (firm_links.monthly_limit, 0060); 0 means no limit.
export const FREE_MONTHLY = 25;
export const firmLimit = (firm) => (firm && Number.isInteger(firm.monthly_limit) && firm.monthly_limit >= 0 ? firm.monthly_limit : FREE_MONTHLY);
export function monthStart(t) { const d = new Date(t * 1000); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000; }
export function nextMonthStart(t) { const d = new Date(t * 1000); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / 1000; }
// "January 1", for "opens again on ...".
export const reopensOn = (t) => new Date(nextMonthStart(t) * 1000).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
export const isFull = (firm, used) => firmLimit(firm) > 0 && used >= firmLimit(firm);
