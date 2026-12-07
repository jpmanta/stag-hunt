import { test } from "node:test";
import assert from "node:assert/strict";
import { shapeItem, splitFeed, fullFeed } from "./feed.js";

const row = {
  id: 1, kind: "round", company: "Acme", one_liner: "Robots for farms", stage: "seed", amount: "$3M", lead: "Fund X",
  region: "Europe", url: "https://acme.example", founders: "A and B", why: "Big market", best_fit: "angels",
  unclear: "Revenue", sources: JSON.stringify(["https://news.example/a", "javascript:alert(1)", 5]), announced_on: "2026-12-05",
  verified_at: 100,
};

test("the teaser hides everything past the one line", () => {
  const t = shapeItem(row, false);
  assert.equal(t.locked, true);
  assert.equal(t.company, "Acme");
  assert.equal(t.stage, "Seed");
  for (const k of ["amount", "lead", "founders", "why", "sources", "url", "unclear", "best_fit", "region"]) assert.equal(k in t, false, k);
});

test("the full item keeps only web links as sources", () => {
  const f = shapeItem(row, true);
  assert.equal(f.locked, false);
  assert.equal(f.amount, "$3M");
  assert.deepEqual(f.sources, ["https://news.example/a"]);
});

test("a bad url or sources field never breaks the item", () => {
  const f = shapeItem({ ...row, url: "javascript:x", sources: "not json" }, true);
  assert.equal(f.url, null);
  assert.deepEqual(f.sources, []);
});

test("rounds and picks are split", () => {
  const s = splitFeed([row, { ...row, id: 2, kind: "pick", company: "Beta" }], false);
  assert.equal(s.rounds.length, 1);
  assert.equal(s.picks[0].company, "Beta");
});

test("only admins and Data subscribers see full items", () => {
  assert.equal(fullFeed(null), false);
  assert.equal(fullFeed({ role: "member", data_access: 0 }), false);
  assert.equal(fullFeed({ role: "member", data_access: 1 }), true);
  assert.equal(fullFeed({ role: "admin", data_access: 0 }), true);
});
