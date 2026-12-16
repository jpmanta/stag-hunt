#!/usr/bin/env python3
"""Dec 15, 2026: new essay "The Empty Row" (TEDxMIT, a stranger in the one empty row, serendipity).
Jonathan: "Can you add this essay to my website and publish it?" The man he met stays anonymous (his call).
Defines PAGES["/essays/the-empty-row"] right after the newest essay (Thank You x3), built from My Values like the
others, so /essays, /now, sitemap, RSS and older/newer nav pick it up. Also lists it first under Start-ups in the
homepage Essays section (that list is hand-written in HOME_PAGE).
Usage: python3 tools/patch-2026-12-15-empty-row.py <start.js> <new.js>   (reads tools/the-empty-row.md)"""
import io, json, os, re, sys, html
src, dst = sys.argv[1], sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__))
s = io.open(src, encoding="utf8").read()
assert 'PAGES["/essays/the-empty-row"]' not in s, "already patched"
md = io.open(os.path.join(HERE, "the-empty-row.md"), encoding="utf8").read()

def smart(t):
    t = re.sub(r'(^|[\s(\[—-])"', lambda m: m.group(1) + "\u201c", t)
    t = t.replace('"', "\u201d")
    t = re.sub(r"(\w)'(\w)", "\\1\u2019\\2", t)
    t = re.sub(r"(^|\s)'", "\\1\u2018", t)
    return t.replace("'", "\u2019")

def inline(t):
    t = html.escape(t, quote=False)
    t = smart(t)
    t = re.sub(r"https?://\S+", lambda m: '<a href="%s">%s</a>' % (m.group(0), m.group(0).split("//", 1)[1].split("/", 1)[0]), t)
    return t

lines = md.strip().split("\n")
title = lines[0].lstrip("# ").strip()
body, sources, in_src = [], [], False
for ln in lines[1:]:
    ln = ln.strip()
    if not ln or ln == "---": continue
    if ln.startswith("## "):
        h = ln[3:].strip()
        if h == "Sources": in_src = True; continue
        body.append("<h2>%s</h2>" % inline(h)); continue
    if in_src and ln.startswith("- "): sources.append("<li>%s</li>" % inline(ln[2:])); continue
    body.append("<p>%s</p>" % inline(ln))
DATE = "December 15, 2026"
DESC = "I sat in the one empty row at TEDxMIT and asked a stranger for help with the Wi-Fi. He read my paper on the spot."
main = ('<main class="essay"><p class="back"><a href="/">Jonathan Manta</a></p><h1>%s</h1><p class="date">%s</p><hr class="rule">\n' % (title, DATE)
        + "\n".join(body) + '\n<h2>Sources</h2>\n<ul class="sources">' + "".join(sources) + '</ul>\n<footer><a href="/">Back to home</a></footer></main>')
J = lambda x: json.dumps(x, ensure_ascii=True)
line = ('/* Dec 15, 2026: new essay "The Empty Row" (TEDxMIT, serendipity; the man stays anonymous). Script: tools/patch-2026-12-15-empty-row.py */ '
        'PAGES["/essays/the-empty-row"] = PAGES["/essays/my-values"].replace(/<title>[\\s\\S]*?<\\/title>/, () => %s).replace(/<meta name="description" content="[^"]*">/, () => %s).replace(/<main class="essay">[\\s\\S]*<\\/main>/, () => %s);\n'
        % (J("<title>%s \u00b7 Jonathan Manta</title>" % title), J('<meta name="description" content="%s">' % html.escape(DESC)), J(main)))
li = '<li><a href="/essays/the-empty-row">%s</a> <span class="when">December 2026</span></li>' % title
A = '<p class="year">Start-ups</p><ul class="lines"><li><a href="/essays/building-my-cathedral">'
B = '<p class="year">Start-ups</p><ul class="lines">' + li + '<li><a href="/essays/building-my-cathedral">'
assert s.count(A) == 1, "homepage Start-ups anchor"
line += ('/* Dec 15: homepage essay groups (they set the /essays folders): Start-ups, first */ ["/", "/index.html"].forEach((k) => { if (typeof PAGES[k] === "string" && PAGES[k].split(%s).length === 2) PAGES[k] = PAGES[k].replace(%s, () => %s); });\n'
         % (J(A), J(A), J(B)))
anchor = '/* Dec 11: new essay "Thank You, Thank You, Thank You"'
i = s.index(anchor); assert s.count(anchor) == 1
j = s.index("\n", i) + 1
s = s[:j] + line + s[j:]

# Sign-off doodle (rule: every new essay gets its own doodle beside "Thanks for reading. — Jonathan"; the Dec 1 and
# Dec 13 maps don't know this slug). Same kit, ink and one-play rules: copied from the Dec 1 patch, like Dec 13.
a = s.index("/* Dec 1, ~7:20am: doodles across the site")
b = s.index("const __dkFetch = worker_default.fetch;", a)
blk = s[a:b]
helpers = blk[blk.index("  const P = "):blk.index("  const spark = ")]
kit = blk[blk.index("  const K = "):]
for name in ("const BASE = ", "const CSS = ", "const HOVER = ", "const EXTRA = "):
    assert kit.count(name) == 1, name
def chair(x, who):
    c = 'P("M%d 31v11M%d 37h8M%d 37v5")' % (x, x, x + 8)
    if who: c += ' + P("M%g 25.5a2.4 2.4 0 1 0 .01 0") + P("M%g 29q-2.5 3-1.6 8h5", "i2")' % (x + 4.5, x + 4.5)
    return c
row = 'svg("dd-row", G("p-door", P("M14.5 5h11v21h-11Z") + P("M17 16.5v.5", "i2")) + P("M13 4.5v22M27 4.5v22M12 26.5h16", "i2") + G("p-x p-ray", P("M20 9v4M17 11h6M16 14l-1.5 1.5M24 14l1.5 1.5", "i2")) + %s + G("p-seat", %s) + %s)' % (chair(2, True), chair(15.5, False), chair(29, True))
patch2 = r"""
/* Dec 15, 2026: sign-off doodle for The Empty Row: a row of three seats, two taken and the middle one empty, under a
   door. On hover, tap or scroll the door swings open, light comes through, and the empty seat nods. Same kit as the
   other essays (copied from the Dec 1 patch). Reduced motion: still. Script: tools/patch-2026-12-15-empty-row.py. */
(() => {
""" + helpers + "  const ER_SVG = " + row + r""";
  const ER_CSS = "<style id=\"er-doodle\">.dd-row .p-door{transform-box:view-box;transform-origin:14.5px 5px!important}.dd-row .p-seat{transform-box:view-box;transform-origin:20px 42px!important}"
    + "@keyframes dz-erdoor{0%,100%{transform:none}35%,75%{transform:scaleX(.3)}}"
    + "@keyframes dz-erray{0%,25%{opacity:0}45%,70%{opacity:1}100%{opacity:0}}"
    + "@keyframes dz-erseat{0%,40%,100%{transform:none}55%{transform:translateY(-1.5px)}70%{transform:none}}"
    + "@media (prefers-reduced-motion:no-preference){.dd-row.dd-go .p-door{animation:dz-erdoor 1.4s ease-in-out}.dd-row.dd-go .p-ray{animation:dz-erray 1.4s linear}.dd-row.dd-go .p-seat{animation:dz-erseat 1.4s ease-in-out}}</style>";
""" + kit + r"""  const __erDoodleFetch = worker_default.fetch;
  worker_default.fetch = async function (request, env, ctx) {
    const r = await __erDoodleFetch.call(this, request, env, ctx);
    const ct = (r && r.headers.get("content-type")) || "";
    if (request.method !== "GET" || !r || !r.ok || !ct.includes("text/html")) return r;
    if (new URL(request.url).pathname.replace(/\/+$/, "") !== "/essays/the-empty-row") return r;
    let h = await r.text();
    const TAG = "<p class=\"so-name\">Thanks for reading. <span>— Jonathan</span>";
    if (!h.includes(TAG) || h.includes(TAG + "<svg")) return new Response(h, r);
    h = h.replace(TAG, () => TAG + ER_SVG);
    const kit = h.includes("id=\"doodle-kit\"");
    const fresh = !h.includes("id=\"doodle-hover-js\"") && !h.includes("id=\"doodle-base\"");
    h = h.replace("</head>", () => (fresh ? BASE : "") + (kit ? "" : CSS) + ER_CSS + "</head>");
    if (!kit) h = h.replace("</body>", () => (fresh ? HOVER : "") + EXTRA + "</body>");
    const hd = new Headers(r.headers); hd.delete("content-length"); hd.delete("etag");
    return new Response(h, { status: r.status, statusText: r.statusText, headers: hd });
  };
})();
"""
s = s.rstrip("\n") + patch2
io.open(dst, "w", encoding="utf8").write(s)
print("wrote", dst)
