import { test } from "node:test";
import assert from "node:assert/strict";
import { slugify, checkSlug, checkWebhook, firmPayload, postToWebhook, SAMPLE_APP } from "./firms.js";

test("firm names become clean links", () => {
  assert.equal(slugify("Acme Ventures"), "acme-ventures");
  assert.equal(slugify("  Café & Co. Capital!! "), "cafe-co-capital");
  assert.equal(checkSlug("acme-ventures"), null);
  assert.match(checkSlug("Acme"), /lowercase/);
  assert.match(checkSlug("-acme"), /lowercase/);
  assert.match(checkSlug("admin"), /taken/);
  assert.match(checkSlug(""), /lowercase/);
});

test("webhooks must be public https addresses that aren't Stag Hunt", () => {
  assert.deepEqual(checkWebhook("https://hooks.zapier.com/hooks/catch/1/abc/"), { url: "https://hooks.zapier.com/hooks/catch/1/abc/", host: "hooks.zapier.com" });
  assert.deepEqual(checkWebhook(""), { url: null, host: null });
  assert.match(checkWebhook("http://hooks.zapier.com/x").error, /https/);
  assert.match(checkWebhook("https://localhost/x").error, /public/);
  assert.match(checkWebhook("https://10.0.0.1/x").error, /public/);
  assert.match(checkWebhook("https://[::1]/x").error, /public/);
  assert.match(checkWebhook("https://staghunts.com/api/x").error, /Stag Hunt/);
  assert.match(checkWebhook("https://u:p@example.com/x").error, /password/);
  assert.match(checkWebhook("not a url").error, /valid/);
});

test("the payload carries only what the founder typed, with flat names for CRMs", () => {
  const p = firmPayload({ ...SAMPLE_APP, firm_consent_at: 1800000000 }, { name: "Acme Ventures", slug: "acme" }, 1800000060);
  assert.equal(p.firm_link, "https://staghunts.com/f/acme");
  assert.equal(p.founder_first_name, "Sample"); assert.equal(p.founder_last_name, "Founder");
  assert.equal(p.founder_linkedin, "https://www.linkedin.com/in/sample");
  assert.equal(p.company_domain, "example.com");
  assert.equal(p.founder_consented_at, "2027-01-15T08:00:00.000Z");
  for (const v of Object.values(p)) assert.ok(v === null || ["string", "number", "boolean"].includes(typeof v));
  assert.ok(!("claimed_by" in p) && !("interview_id" in p) && !("min_tier" in p));
  const site = firmPayload({ ...SAMPLE_APP, founder_link: "https://me.dev" }, { name: "A", slug: "a" }, 1800000000);
  assert.equal(site.founder_linkedin, null);
});

test("sending reports success, refusal and timeouts without throwing", async () => {
  assert.deepEqual(await postToWebhook(async () => ({ status: 200 }), "https://x.com", {}), { ok: true, status: "sent (200)" });
  assert.deepEqual(await postToWebhook(async () => ({ status: 410 }), "https://x.com", {}), { ok: false, status: "refused (410)" });
  assert.deepEqual(await postToWebhook(async () => { throw new TypeError("dns"); }, "https://x.com", {}), { ok: false, status: "could not connect" });
  const slow = (_, o) => new Promise((_, rej) => o.signal.addEventListener("abort", () => rej(Object.assign(new Error("a"), { name: "AbortError" }))));
  assert.deepEqual(await postToWebhook(slow, "https://x.com", {}, 20), { ok: false, status: "timed out" });
});

import { cleanDealTypes, interviewVars } from "./firms.js";
test("deal types: keeps known kinds in order, all or none means any", () => {
  assert.equal(cleanDealTypes(["Real estate", "startup", "bogus"]), "startup,Real estate");
  assert.equal(cleanDealTypes([]), null);
  assert.equal(cleanDealTypes(["startup", "Private equity", "Real estate", "Private credit", "Other"]), null);
});
test("interview vars: startup-only firm skips the raise question", () => {
  const v = interviewVars({ name: "Specific Knowledge Ventures", deal_types: "startup" });
  assert.equal(v.firm_focus, "startups only");
  assert.equal(v.opener, "What are you building?");
  assert.equal(v.firm_for, " for Specific Knowledge Ventures");
  assert.equal(interviewVars(null).firm_name, "none");
  assert.equal(interviewVars(null).prior, "none");
  assert.equal(interviewVars({ name: "X {{y}}", deal_types: "startup,Real estate" }).firm_focus, "startups and real estate only");
  assert.ok(!interviewVars({ name: "X {{y}}", deal_types: null }).firm_name.includes("{"));
  assert.equal(interviewVars({ name: "Two Rivers", deal_types: "startup,Real estate" }).opener, "Is it a startup or a real estate deal?");
  assert.equal(interviewVars({ name: "Y", deal_types: "startup,Real estate,Private credit" }).opener, "Is it a startup, a real estate deal or private credit?");
});

import { priorSummary, againOpener } from "./firms.js";
test("applying again: the interviewer gets a plain summary and a welcome back", () => {
  const a = { company: "Acme {{x}}", one_liner: "Robots for farms.", round_type: "SAFE", raise_amount: "$1M", traction: "3 pilots", customers: null };
  const s = priorSummary(a);
  assert.ok(s.startsWith("Company: Acme x. What it does: Robots for farms. Raising: SAFE, $1M"));
  assert.ok(!s.includes("{") && !s.includes("Customers"));
  assert.equal(againOpener(a), "Welcome back. Last time you told us about Acme x. What's changed since then?");
  assert.ok(priorSummary({ company: "A", traction: "x".repeat(5000) }).length <= 1400);
});

import { firmLimit, monthStart, nextMonthStart, reopensOn, isFull, FREE_MONTHLY } from "./firms.js";
test("the free plan takes 25 applications a month and starts over on the 1st", () => {
  assert.equal(FREE_MONTHLY, 25);
  assert.equal(firmLimit({}), 25);
  assert.equal(firmLimit({ monthly_limit: null }), 25);
  assert.equal(firmLimit({ monthly_limit: 100 }), 100);
  assert.equal(firmLimit({ monthly_limit: 0 }), 0);
  assert.equal(isFull({}, 24), false);
  assert.equal(isFull({}, 25), true);
  assert.equal(isFull({ monthly_limit: 0 }, 9999), false);
  const t = Date.UTC(2026, 11, 17, 18) / 1000;
  assert.equal(monthStart(t), Date.UTC(2026, 11, 1) / 1000);
  assert.equal(nextMonthStart(t), Date.UTC(2027, 0, 1) / 1000);
  assert.equal(reopensOn(t), "January 1");
});
