import { test } from "node:test";
import assert from "node:assert/strict";
import { dollars, withRunway } from "./runway.js";

test("reads the money people say", () => {
  assert.equal(dollars("$1.5M"), 1.5e6);
  assert.equal(dollars("$400K a month"), 4e5);
  assert.equal(dollars("$40k a month"), 4e4);
  assert.equal(dollars("250,000"), 250000);
  assert.equal(dollars("1,5 millones"), 1.5e6);
  assert.equal(dollars("almost nothing"), null);
  assert.equal(dollars(""), null);
});

test("adds estimated runway when it wasn't said", () => {
  const f = withRunway({ raise_amount: "$3M", burn: "$114K a month", round_buys: "Reaching $50K a month in June 2027. Runway was not said." });
  assert.equal(f.round_buys, "Reaching $50K a month in June 2027. About 26 months of runway (estimated).");
  assert.equal(withRunway({ raise_amount: "$2M", burn: "$100k", round_buys: "" }).round_buys, "About 20 months of runway (estimated).");
});

test("leaves a stated runway, and anything it can't work out, alone", () => {
  const said = { raise_amount: "$2M", burn: "$100k", round_buys: "Series A, 18 months of runway." };
  assert.equal(withRunway(said), said);
  const idea = { raise_amount: "$500k", burn: "", round_buys: "First 10 customers." };
  assert.equal(withRunway(idea), idea);
  assert.equal(withRunway({ raise_amount: "$500k", burn: "almost nothing", round_buys: "x. Runway: " }).round_buys, "x.");
});
