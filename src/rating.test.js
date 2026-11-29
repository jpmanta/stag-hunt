import { test } from "node:test";
import assert from "node:assert/strict";
import { rate, START } from "./rating.js";

const call = (deal, member, yes, outcome, at = 1) => ({ deal, member, yes, outcome, at });

test("no outcome, no change", () => {
  assert.equal(rate([call("d", "a", 1, null)]).size, 0);
});

test("the right call beats the wrong one, by the same amount", () => {
  const r = rate([call("d", "a", 1, "breakout"), call("d", "b", 0, "breakout")]);
  assert.equal(r.get("a").rating, START + 16);
  assert.equal(r.get("b").rating, START - 16);
  assert.equal(r.get("a").n, 1);
});

test("a no on a company that failed is a good call", () => {
  const r = rate([call("d", "a", 1, "dead"), call("d", "b", 0, "dead")]);
  assert.ok(r.get("b").rating > r.get("a").rating);
});

test("agreeing moves nobody", () => {
  const r = rate([call("d", "a", 1, "on_track"), call("d", "b", 1, "on_track")]);
  assert.equal(r.get("a").rating, START);
  assert.equal(r.get("b").rating, START);
  assert.equal(r.get("b").n, 1);
});

test("beating a stronger member earns more", () => {
  const warm = [call("w1", "a", 1, "breakout", 1), call("w1", "x", 0, "breakout", 1)];
  const r = rate([...warm, call("d", "a", 1, "dead", 2), call("d", "b", 0, "dead", 2), call("d2", "c", 1, "breakout", 3), call("d2", "x", 0, "breakout", 3)]);
  // b beat a (rated 1216), c beat x (rated 1184)
  assert.ok(r.get("b").rating - START > r.get("c").rating - START);
});

test("points are kept: the total never changes", () => {
  const r = rate([call("d", "a", 1, "breakout"), call("d", "b", 0, "breakout"), call("d", "c", 0, "breakout")]);
  const sum = [...r.values()].reduce((s, v) => s + v.rating, 0);
  assert.equal(sum, 3 * START);
});
