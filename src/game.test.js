import { test } from "node:test";
import assert from "node:assert/strict";
import { play, headToHead, titleFor, stagOrder, seasonStart, RANK_AT } from "./game.js";

const JAN1_2027 = 1798779600;   // midnight Jan 1, 2027, Eastern
const call = (deal, member, yes, outcome, at = JAN1_2027 + 100) => ({ deal, member, yes, outcome, at });

test("season starts at midnight Jan 1, Eastern", () => {
  assert.deepEqual(seasonStart(JAN1_2027 + 3600), { year: 2027, start: JAN1_2027 });
  assert.equal(seasonStart(JAN1_2027 - 3600).year, 2026);
});

test("a unicorn counts as a good outcome for the rating", () => {
  const { members } = play({ calls: [call("d", "a", 1, "unicorn"), call("d", "b", 0, "unicorn")], deals: [], now: JAN1_2027 + 200 });
  assert.ok(members.get("a").rating > members.get("b").rating);
});

test("only the sharer owns the stag call", () => {
  const deals = [{ id: "d", poster: "s", hunt: "h", outcome: "unicorn", at: 1, stage: "pre_seed" }];
  const { members, hunts } = play({ calls: [call("d", "a", 1, "unicorn")], deals, now: JAN1_2027 });
  assert.deepEqual(members.get("s").first, ["d"]);
  assert.equal(members.get("s").earliest, 1);
  assert.equal(members.get("a").first.length, 0);
  assert.deepEqual(hunts.get("h"), { n: 1, good: 1, stags: 1 });
});

test("contrarian: a right yes against most of the others", () => {
  const calls = [call("d", "a", 1, "breakout"), call("d", "b", 0, "breakout"), call("d", "c", 0, "breakout")];
  const { members } = play({ calls, deals: [], now: JAN1_2027 });
  assert.equal(members.get("a").contrarian, 1);
  assert.equal(members.get("b").contrarian, 0);
});

test("no contrarian with only one other caller, or when it went badly", () => {
  assert.equal(play({ calls: [call("d", "a", 1, "breakout"), call("d", "b", 0, "breakout")], deals: [], now: 0 }).members.get("a").contrarian, 0);
  const calls = [call("d", "a", 1, "dead"), call("d", "b", 0, "dead"), call("d", "c", 0, "dead")];
  assert.equal(play({ calls, deals: [], now: 0 }).members.get("a").contrarian, 0);
});

test("head to head counts only disagreements", () => {
  const calls = [call("1", "a", 1, "breakout"), call("1", "b", 0, "breakout"), call("2", "a", 1, "dead"), call("2", "b", 0, "dead"), call("3", "a", 1, "dead"), call("3", "b", 1, "dead")];
  const { h2h } = play({ calls, deals: [], now: 0 });
  assert.deepEqual(headToHead(h2h, "a"), [{ member: "b", won: 1, lost: 1 }]);
});

test("season change counts only this season's outcomes", () => {
  const calls = [call("old", "a", 1, "breakout", JAN1_2027 - 10), call("old", "b", 0, "breakout", JAN1_2027 - 10),
    call("new", "a", 0, "breakout"), call("new", "b", 1, "breakout")];
  const { members } = play({ calls, deals: [], now: JAN1_2027 + 500 });
  assert.ok(members.get("b").season > 0 && members.get("a").season < 0);
  assert.equal(members.get("a").season_n, 1);
});

test("titles only once ranked", () => {
  assert.equal(titleFor(1900, RANK_AT - 1), null);
  assert.equal(titleFor(1900, RANK_AT), "Grandmaster");
  assert.equal(titleFor(1450, RANK_AT), "Expert");
  assert.equal(titleFor(1300, RANK_AT), null);
});

test("the list ranks hit rate, not volume, and unranked come last", () => {
  const m = (shared, shared_good, stags) => ({ shared, shared_good, stags });
  const spammer = m(40, 8, 1), sharp = m(10, 6, 0), newbie = m(2, 2, 1);
  assert.deepEqual([newbie, spammer, sharp].sort(stagOrder), [sharp, spammer, newbie]);
});

import { streaks, monthOf, goalFor } from "./game.js";
const DAY = 86400, DEC15_2026 = JAN1_2027 - 17 * DAY;

test("months are counted in Eastern time", () => {
  assert.equal(monthOf(JAN1_2027 - 60), "2026-12");
  assert.equal(monthOf(JAN1_2027 + 60), "2027-01");
});

test("streak counts months in a row, best keeps the longest", () => {
  const oct = DEC15_2026 - 61 * DAY, nov = DEC15_2026 - 30 * DAY, aug = DEC15_2026 - 122 * DAY;
  assert.deepEqual(streaks([aug, oct, nov, DEC15_2026, DEC15_2026], DEC15_2026), { current: 3, best: 3, this_month: true });
});

test("a streak still stands until a whole month passes with no deal", () => {
  const nov = DEC15_2026 - 30 * DAY, oct = DEC15_2026 - 61 * DAY;
  assert.deepEqual(streaks([oct, nov], DEC15_2026), { current: 2, best: 2, this_month: false });
  assert.deepEqual(streaks([oct], DEC15_2026), { current: 0, best: 1, this_month: false });
  assert.deepEqual(streaks([], DEC15_2026), { current: 0, best: 0, this_month: false });
});

test("goal is one deal a month each", () => {
  assert.equal(goalFor(3), 36);
  assert.equal(goalFor(0), 12);
});

test("a black swan and a white stag earn the sharer a plaque and count as good", () => {
  const deals = [{ id: "w", poster: "s", hunt: "h", outcome: "white_stag", at: 1, stage: "seed" },
    { id: "b", poster: "s", hunt: "h", outcome: "black_swan", at: 2, stage: "seed" }];
  const { members, hunts } = play({ calls: [call("w", "a", 1, "white_stag"), call("w", "c", 0, "white_stag")], deals, now: JAN1_2027 });
  assert.deepEqual(members.get("s").first, ["w", "b"]);
  assert.equal(members.get("s").shared_good, 2);
  assert.deepEqual(hunts.get("h"), { n: 2, good: 2, stags: 2 });
  assert.ok(members.get("a").rating > members.get("c").rating);
});

test("Dec 15: a hare ($10M) earns a plaque and counts as good, but not the Earliest feat", () => {
  const deals = [{ id: "h1", poster: "s", hunt: "h", outcome: "hare", at: 1, stage: "idea" },
    { id: "u1", poster: "s", hunt: "h", outcome: "unicorn", at: 2, stage: "pre_seed" }];
  const { members } = play({ calls: [], deals, now: JAN1_2027 });
  assert.deepEqual(members.get("s").first, ["h1", "u1"]);
  assert.equal(members.get("s").shared_good, 2);
  assert.equal(members.get("s").earliest, 1);
});
