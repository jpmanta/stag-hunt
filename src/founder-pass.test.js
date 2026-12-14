import { test } from "node:test";
import assert from "node:assert/strict";
import { makePass, readPass } from "./founder-pass.js";

const S = "secret-for-tests", T = 1_800_000_000;
test("a pass reads back its email", async () => { assert.equal(await readPass(S, await makePass(S, "a@b.co", T), T + 60), "a@b.co"); });
test("an expired pass is refused", async () => { assert.equal(await readPass(S, await makePass(S, "a@b.co", T, 1), T + 86401), null); });
test("another secret is refused", async () => { assert.equal(await readPass("other", await makePass(S, "a@b.co", T), T), null); });
test("a changed email is refused", async () => {
  const p = await makePass(S, "a@b.co", T), [, sig] = p.split(".");
  const body = btoa(JSON.stringify({ e: "evil@x.co", x: T + 999999 })).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  assert.equal(await readPass(S, body + "." + sig, T), null);
});
test("junk is refused", async () => { for (const j of [undefined, "", "abc", "a.b.c", "x".repeat(700), "!!.??"]) assert.equal(await readPass(S, j, T), null); });
