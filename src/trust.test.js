import { test } from "node:test";
import assert from "node:assert/strict";
import { sealBody, sealedChanges, answerProblem, SEALED_FIELDS, INVESTING, companyEmailProblem, countsToward, countsSql, investedAsProblem, bothChecks } from "./trust.js";

// Made-up deal and members only.
const DEAL = {
  id: "d0000000-0000-4000-8000-000000000001", poster_id: "sam-sample-1", created_at: 1798000000, investing_at: 1798000000,
  company: "Acme Water", website: "https://acme.example", round_type: "SAFE", raise_amount: "$1M",
  valuation_cap: "$10M", discount: "", min_tier: 25000, one_liner: "Clean water for small towns",
};
const sha = async (s) => Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))).toString("hex");

test("a seal holds the sealed facts, who shared it, when, and the investing statement", () => {
  const b = JSON.parse(sealBody(DEAL));
  assert.equal(b.deal, DEAL.id);
  assert.equal(b.by, "sam-sample-1");
  assert.equal(b.shared_at, 1798000000);
  assert.deepEqual(b.investing, { at: 1798000000, version: INVESTING.version, text: INVESTING.text });
  assert.deepEqual(Object.keys(b.fields), SEALED_FIELDS);
  assert.equal(b.fields.min_tier, "25000");
  assert.equal(b.fields.discount, null);
  assert.equal("one_liner" in b.fields, false);
});

test("the same deal always seals to the same hash, and any sealed change breaks it", async () => {
  assert.equal(await sha(sealBody(DEAL)), await sha(sealBody({ ...DEAL })));
  assert.notEqual(await sha(sealBody(DEAL)), await sha(sealBody({ ...DEAL, valuation_cap: "$20M" })));
  assert.notEqual(await sha(sealBody(DEAL)), await sha(sealBody({ ...DEAL, created_at: DEAL.created_at - 86400 })));
});

test("editing a sealed fact is caught; other fields and untouched ones are not", () => {
  assert.deepEqual(sealedChanges(DEAL, { company: "Acme Water", one_liner: "New words" }), []);
  assert.deepEqual(sealedChanges(DEAL, { company: "Beta Water", valuation_cap: "$10M" }), [{ field: "company", before: "Acme Water", after: "Beta Water" }]);
  assert.deepEqual(sealedChanges(DEAL, { min_tier: 50000 }), [{ field: "min_tier", before: "25000", after: "50000" }]);
});

test("empty and missing mean the same, so a blank form field is not a change", () => {
  assert.deepEqual(sealedChanges(DEAL, { discount: null }), []);
  assert.deepEqual(sealedChanges({ ...DEAL, discount: null }, { discount: "" }), []);
  assert.deepEqual(sealedChanges(DEAL, { discount: "20%" }), [{ field: "discount", before: null, after: "20%" }]);
});

test("only the sharer answers an intro request, once, with yes or no", () => {
  const deal = { poster_id: "sam-sample-1" };
  const sam = { id: "sam-sample-1" }, ada = { id: "ada-sample-2" };
  assert.equal(answerProblem({ status: "waiting" }, deal, sam, true), null);
  assert.equal(answerProblem({ status: "waiting" }, deal, sam, false), null);
  assert.match(answerProblem({ status: "waiting" }, deal, ada, true), /Only the member who shared/);
  assert.match(answerProblem({ status: "accepted" }, deal, sam, false), /already answered/);
  assert.match(answerProblem({ status: "emailed" }, deal, sam, true), /already answered/);
  assert.match(answerProblem(null, deal, sam, true), /no request/);
  assert.match(answerProblem({ status: "waiting" }, deal, sam, "yes"), /Accept or decline/);
});

test("a founder's email confirms only on the company's own domain", () => {
  assert.equal(companyEmailProblem("anna@acme.example", "https://acme.example"), null);
  assert.equal(companyEmailProblem("Anna@Acme.Example", "https://www.acme.example/about"), null);
  assert.equal(companyEmailProblem("anna@acme.example", "app.acme.example"), null);
  assert.equal(companyEmailProblem("anna@mail.acme.example", "https://acme.example"), null);
  assert.match(companyEmailProblem("anna@gmail.com", "https://acme.example"), /work email/);
  assert.match(companyEmailProblem("anna@gmail.com", "https://gmail.com"), /work email/);
  assert.match(companyEmailProblem("anna@notacme.example", "https://acme.example"), /acme\.example/);
  assert.match(companyEmailProblem("anna@acme.example", ""), /website/);
  assert.match(companyEmailProblem("not an email", "https://acme.example"), /email address/);
});

test("only verified deals count, except older deals inside their window", () => {
  const t = 1800000000;
  assert.equal(countsToward({ verified_at: t - 10 }, t), true);
  assert.equal(countsToward({ verified_at: null, verify_by: null }, t), false);
  assert.equal(countsToward({ verified_at: null, verify_by: t + 60 }, t), true);
  assert.equal(countsToward({ verified_at: null, verify_by: t - 60 }, t), false);
  assert.match(countsSql("x"), /^\(x\.verified_at IS NOT NULL OR x\.verify_by > /);
});

test("only the member's own money can be verified", () => {
  assert.equal(investedAsProblem("self", ""), null);
  assert.equal(investedAsProblem("own_entity", "Manta Family Trust"), null);
  assert.match(investedAsProblem("own_entity", " "), /name of your company/);
  assert.match(investedAsProblem("fund", "Acme Fund I"), /fund or SPV/);
  assert.match(investedAsProblem(undefined), /how you invested/);
});

test("a deal is verified only once both checks pass", () => {
  assert.equal(bothChecks({ company_ok_at: 1 }), false);
  assert.equal(bothChecks({ proof_ok_at: 1 }), false);
  assert.equal(bothChecks({ company_ok_at: 1, proof_ok_at: 2 }), true);
});
