import { test } from "node:test";
import assert from "node:assert/strict";
import { checkSlots, checkPick, openSlots, when, eventBody, meetLink, encryptToken, decryptToken, validZone } from "./founder-calls.js";

const T = 1800000000;   // a fixed "now"
const H = 3600;

test("offered times are rounded to the minute, de-duplicated and sorted", () => {
  assert.deepEqual(checkSlots([T + 3 * H + 30, T + 2 * H, T + 2 * H], T), [T + 2 * H, T + 3 * H]);
});
test("offered times must be at least an hour away, within 30 days, and at most five", () => {
  assert.match(checkSlots([T + 10 * 60], T), /an hour/);
  assert.match(checkSlots([T + 31 * 86400], T), /30 days/);
  assert.match(checkSlots([1, 2, 3, 4, 5, 6].map((i) => T + i * H + H), T), /up to 5/);
  assert.match(checkSlots([], T), /at least one/);
  assert.match(checkSlots("x", T), /at least one/);
});
test("the founder can only pick an offered time that hasn't passed", () => {
  const slots = [T + 2 * H, T + 3 * H];
  assert.equal(checkPick(slots, T + 2 * H, T), null);
  assert.match(checkPick(slots, T + 4 * H, T), /offered/);
  assert.match(checkPick(slots, T + 2 * H, T + 2 * H - 60), /passed/);
  assert.deepEqual(openSlots(slots, T + 2 * H), [T + 3 * H]);
});
test("times read in the given zone, and a bad zone falls back to Eastern", () => {
  assert.match(when(T, "America/New_York"), /at .* (EST|EDT)$/);
  assert.match(when(T, "Not/AZone"), /(EST|EDT)$/);
  assert.equal(validZone("Europe/London"), "Europe/London");
  assert.equal(validZone("nope"), null);
});
test("the event invites both people and asks Google for a Meet link", () => {
  const e = eventBody({ id: "c1", start: T, minutes: 30, company: "Acme", founderName: "Sam Sample", founderEmail: "sam@example.com", memberName: "Pat Example", memberEmail: "pat@example.com" });
  assert.deepEqual(e.attendees.map((a) => a.email), ["sam@example.com", "pat@example.com"]);
  assert.equal(new Date(e.end.dateTime) - new Date(e.start.dateTime), 30 * 60 * 1000);
  assert.equal(e.conferenceData.createRequest.conferenceSolutionKey.type, "hangoutsMeet");
  assert.equal(meetLink({ conferenceData: { entryPoints: [{ entryPointType: "video", uri: "https://meet.google.com/x" }] } }), "https://meet.google.com/x");
  assert.equal(meetLink({ hangoutLink: "https://meet.google.com/y" }), "https://meet.google.com/y");
});
test("the Google token is stored encrypted and only the same secret opens it", async () => {
  const box = await encryptToken("s3cret", "refresh-token-123");
  assert.ok(!box.includes("refresh-token"));
  assert.equal(await decryptToken("s3cret", box), "refresh-token-123");
  await assert.rejects(decryptToken("other", box));
});
