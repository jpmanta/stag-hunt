import { test } from "node:test";
import assert from "node:assert/strict";
import { league, match } from "./league.js";

const Y26 = 1767243600 + 86400 * 30;   // early 2026
const Y27 = 1798779600 + 86400 * 30;   // early 2027
const deal = (id, hunt, outcome, at, poster = "p" + id) => ({ id, hunt, outcome, at, poster });

test("board by board: better outcome wins, same outcome draws", () => {
  assert.deepEqual(match(["unicorn", "dead"], ["on_track"]), { w: 1, d: 0, l: 1 });
  assert.deepEqual(match(["dead"], ["dead"]), { w: 0, d: 1, l: 0 });
});

test("the winning hunt gains rating, the loser gives the same back", () => {
  const { hunts, matches } = league({ deals: [deal(1, "A", "breakout", Y26), deal(2, "B", "dead", Y26)], now: Y26 + 100 });
  assert.ok(hunts.get("A").rating > 1200 && hunts.get("B").rating < 1200);
  assert.equal(hunts.get("A").rating + hunts.get("B").rating, 2400);
  assert.equal(matches[0].winner, "A");
  assert.equal(hunts.get("A").w, 1);
});

test("a hunt alone in a season plays nobody", () => {
  const { hunts, matches } = league({ deals: [deal(1, "A", "breakout", Y26)], now: Y26 });
  assert.equal(matches.length, 0);
  assert.equal(hunts.get("A").rating, 1200);
});

test("seasons follow when the outcome was confirmed; past seasons are final", () => {
  const deals = [deal(1, "A", "unicorn", Y26, "s"), deal(2, "B", "dead", Y26), deal(3, "B", "breakout", Y27), deal(4, "A", "dead", Y27)];
  const { awards, hunts } = league({ deals, now: Y27 + 100 });
  const hos = awards.filter((a) => a.award === "Hunt of the Season");
  assert.deepEqual(hos.map((a) => [a.season, a.hunt, a.final]), [[2027, "B", false], [2026, "A", true]]);
  assert.deepEqual(hunts.get("A").wins, [2026]);
  assert.ok(awards.some((a) => a.award === "Stag of the Season" && a.member === "s" && a.season === 2026));
});

test("caller of the season needs enough calls and a gain", () => {
  const c = (d, m, yes) => ({ deal: d, member: m, yes, outcome: "breakout", at: Y26 });
  const calls = [1, 2, 3].flatMap((d) => [c(d, "good", 1), c(d, "bad", 0)]);
  const { awards } = league({ deals: [], calls, now: Y27 });
  const a = awards.find((x) => x.award === "Caller of the Season");
  assert.equal(a.member, "good"); assert.equal(a.final, true);
  assert.equal(league({ deals: [], calls: calls.slice(0, 4), now: Y27 }).awards.length, 0);
});
