// Keeps the public pages consistent: one mark, labeled icons, one version number per file.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "public");
const pages = [];
(function walk(dir) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (f.endsWith(".html")) pages.push([path.relative(root, p), fs.readFileSync(p, "utf8")]);
  }
})(decodeURIComponent(root));

test("every icon is hidden from readers or labeled", () => {
  for (const [name, html] of pages)
    for (const tag of html.match(/<svg\b[^>]*>/g) || [])
      assert.ok(/aria-hidden="true"/.test(tag) || /role="img"/.test(tag), name + ": " + tag.slice(0, 80));
});

test("the mark keeps its numbers", () => {
  for (const [name, html] of pages) {
    if (!html.includes('x="12.7" y="4.3"')) continue;
    assert.ok(html.includes('<rect x="12.7" y="4.3" width="7" height="7"') && html.includes('<rect x="4.3" y="12.7" width="7" height="7"'), name);
  }
});

test("each file has one version number on every page", () => {
  const seen = {};
  for (const [name, html] of pages)
    for (const m of html.matchAll(/(?:href|src)="(\/[\w\/.-]+\.(?:css|js))\?v=(\d+)"/g)) {
      seen[m[1]] ??= [m[2], name];
      assert.equal(m[2], seen[m[1]][0], m[1] + " differs between " + name + " and " + seen[m[1]][1]);
    }
});

// Dec 15: the fit-to-screen script reads the window width, so the phone line must come first.
// When it came after, iPhones measured a 980px desktop width and shrank pages to 80%.
test("the phone viewport line comes before any script", () => {
  for (const [name, html] of pages) {
    const vp = html.indexOf('<meta name="viewport"'), sc = html.indexOf("<script");
    assert.ok(vp >= 0, name + ": no viewport line");
    assert.ok(sc < 0 || vp < sc, name + ": a script runs before the viewport line");
  }
});
