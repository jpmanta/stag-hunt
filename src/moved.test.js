import { test } from "node:test";
import assert from "node:assert/strict";
import { movedTo } from "./moved.js";

test("an old chapter address goes to the chapter that replaced it", () => {
  assert.equal(movedTo("/learn/story/"), "/learn/the-game/");
  assert.equal(movedTo("/learn/payoff-board/"), "/learn/the-game/");
  assert.equal(movedTo("/learn/best-responses/"), "/learn/the-game/");
  assert.equal(movedTo("/learn/first-principles/"), "/learn/the-game/");
  assert.equal(movedTo("/learn/two-equilibria/"), "/learn/the-proof/");
  assert.equal(movedTo("/learn/trust-threshold/"), "/learn/the-proof/");
  assert.equal(movedTo("/learn/tipping-point/"), "/learn/the-proof/");
  assert.equal(movedTo("/learn/safe-vs-best/"), "/learn/why-groups-settle/");
  assert.equal(movedTo("/learn/group-size/"), "/learn/why-groups-settle/");
  assert.equal(movedTo("/learn/summary/"), "/learn/why-groups-settle/");
});

test("the last slash and index.html make no difference", () => {
  for (const p of ["/learn/story", "/learn/story/", "/learn/story//", "/learn/story/index.html", "/learn/story.html"])
    assert.equal(movedTo(p), "/learn/the-game/", p);
});

test("the old account page opens the profile in the app", () => {
  for (const p of ["/account", "/account/", "/account.html"]) assert.equal(movedTo(p), "/app#/profile", p);
});

test("the old Data and Weekly pages go to Stag Hunt Data on Pricing", () => {
  for (const p of ["/data", "/data/", "/data/index.html", "/picks", "/picks/", "/picks/sample/", "/picks/students/", "/picks/students/index.html"])
    assert.equal(movedTo(p), "/pricing/#data", p);
});

test("pages that never moved are left alone", () => {
  for (const p of ["/", "/learn/", "/learn/the-game/", "/learn/the-proof/", "/learn/why-groups-settle/", "/learn/the-group/rules/",
    "/app", "/login", "/apply/", "/api/me", "/accounts", "/learn/story/extra", "/learn/Story/", "/constructor", ""])
    assert.equal(movedTo(p), null, p);
});

test("every new address is a page of this site", () => {
  for (const p of ["/learn/story", "/learn/tipping-point", "/learn/summary", "/account"]) assert.match(movedTo(p), /^\/[a-z]/);
});

test("the old How it works page opens the homepage video, and its videos stay put", () => {
  for (const p of ["/learn/how-it-works", "/learn/how-it-works/", "/learn/how-it-works/index.html"]) assert.equal(movedTo(p), "/#watch", p);
  assert.equal(movedTo("/learn/how-it-works/walkthrough-investors.mp4"), null);
});

test("the old Why each member decides alone page opens its homepage video, and the rules stay put", () => {
  for (const p of ["/learn/the-group", "/learn/the-group/", "/learn/the-group/index.html"]) assert.equal(movedTo(p), "/#why-alone", p);
  assert.equal(movedTo("/learn/the-group/rules/"), null);
});
