import { test } from "node:test";
import assert from "node:assert/strict";
import { seasonOf, nextSeason } from "./season.js";

const at = (iso) => Date.parse(iso) / 1000;

test("quarters map to seasons in Eastern time", () => {
  assert.equal(seasonOf(at("2026-12-14T12:00:00Z")), "Fall 2026");
  assert.equal(seasonOf(at("2027-01-01T06:00:00Z")), "Winter 2027");
  assert.equal(seasonOf(at("2027-04-15T12:00:00Z")), "Spring 2027");
  assert.equal(seasonOf(at("2027-08-01T12:00:00Z")), "Summer 2027");
});

test("midnight UTC on New Year's is still Fall in New York", () => {
  assert.equal(seasonOf(at("2027-01-01T02:00:00Z")), "Fall 2026");
});

test("next season wraps the year", () => {
  assert.equal(nextSeason("Fall 2026"), "Winter 2027");
  assert.equal(nextSeason("Winter 2027"), "Spring 2027");
  assert.equal(nextSeason("junk"), null);
});
