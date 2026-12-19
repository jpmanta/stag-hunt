// Reading help's Language:
// shows a public page in the reader's language with the site's own saved machine translations (/api/translate).
// Only text that is on the page is sent. The members' app never loads this file. The choice is saved on this device.
"use strict";
(function () {
  const L = [["en","English","English"],["af","Afrikaans","Afrikaans"],["am","አማርኛ","Amharic"],["ar","العربية","Arabic"],["ast","Asturianu","Asturian"],
    ["az","Azərbaycanca","Azerbaijani"],["ba","Башҡортса","Bashkir"],["be","Беларуская","Belarusian"],["bg","Български","Bulgarian"],["bn","বাংলা","Bengali"],
    ["br","Brezhoneg","Breton"],["bs","Bosanski","Bosnian"],["ca","Català","Catalan"],["ceb","Cebuano","Cebuano"],["cs","Čeština","Czech"],["cy","Cymraeg","Welsh"],
    ["da","Dansk","Danish"],["de","Deutsch","German"],["el","Ελληνικά","Greek"],["es","Español","Spanish"],["et","Eesti","Estonian"],["fa","فارسی","Persian"],
    ["ff","Fulfulde","Fula"],["fi","Suomi","Finnish"],["fr","Français","French"],["fy","Frysk","Frisian"],["ga","Gaeilge","Irish"],["gd","Gàidhlig","Scottish Gaelic"],
    ["gl","Galego","Galician"],["gu","ગુજરાતી","Gujarati"],["ha","Hausa","Hausa"],["he","עברית","Hebrew"],["hi","हिन्दी","Hindi"],["hr","Hrvatski","Croatian"],
    ["ht","Kreyòl ayisyen","Haitian Creole"],["hu","Magyar","Hungarian"],["hy","Հայերեն","Armenian"],["id","Bahasa Indonesia","Indonesian"],["ig","Igbo","Igbo"],
    ["ilo","Ilokano","Ilocano"],["is","Íslenska","Icelandic"],["it","Italiano","Italian"],["ja","日本語","Japanese"],["jv","Basa Jawa","Javanese"],["ka","ქართული","Georgian"],
    ["kk","Қазақша","Kazakh"],["km","ខ្មែរ","Khmer"],["kn","ಕನ್ನಡ","Kannada"],["ko","한국어","Korean"],["lb","Lëtzebuergesch","Luxembourgish"],["lg","Luganda","Ganda"],
    ["ln","Lingála","Lingala"],["lo","ລາວ","Lao"],["lt","Lietuvių","Lithuanian"],["lv","Latviešu","Latvian"],["mg","Malagasy","Malagasy"],["mk","Македонски","Macedonian"],
    ["ml","മലയാളം","Malayalam"],["mn","Монгол","Mongolian"],["mr","मराठी","Marathi"],["ms","Bahasa Melayu","Malay"],["my","မြန်မာ","Burmese"],["ne","नेपाली","Nepali"],
    ["nl","Nederlands","Dutch"],["no","Norsk","Norwegian"],["oc","Occitan","Occitan"],["or","ଓଡ଼ିଆ","Odia"],["pa","ਪੰਜਾਬੀ","Punjabi"],["pl","Polski","Polish"],
    ["ps","پښتو","Pashto"],["pt","Português","Portuguese"],["ro","Română","Romanian"],["ru","Русский","Russian"],["sd","سنڌي","Sindhi"],["si","සිංහල","Sinhala"],
    ["sk","Slovenčina","Slovak"],["sl","Slovenščina","Slovenian"],["so","Soomaali","Somali"],["sq","Shqip","Albanian"],["sr","Српски","Serbian"],["su","Basa Sunda","Sundanese"],
    ["sv","Svenska","Swedish"],["sw","Kiswahili","Swahili"],["ta","தமிழ்","Tamil"],["th","ไทย","Thai"],["tl","Tagalog","Tagalog"],["tn","Setswana","Tswana"],
    ["tr","Türkçe","Turkish"],["uk","Українська","Ukrainian"],["ur","اردو","Urdu"],["uz","Oʻzbekcha","Uzbek"],["vi","Tiếng Việt","Vietnamese"],["wo","Wolof","Wolof"],
    ["xh","isiXhosa","Xhosa"],["yi","ייִדיש","Yiddish"],["yo","Yorùbá","Yoruba"],["zh","中文","Chinese"],["zu","isiZulu","Zulu"]];
  const CODES = new Set(L.map((x) => x[0])), RTL = new Set(["ar", "he", "fa", "ur", "ps", "sd", "yi"]);
  const KEY = "sh-a11y", root = document.documentElement, page = location.pathname;
  const PAGES = /^\/(|login|apply\/|apply\/well\/|contact\/|terms\/|privacy\/|pitch\/|pricing\/|learn\/|learn\/[a-z-]+\/|learn\/[a-z-]+\/[a-z-]+\/)$/;
  const SKIP = "script,style,noscript,svg,code,pre,textarea,select,option,[translate=no],.notranslate";
  const ATTRS = ["placeholder", "title", "aria-label", "alt"];
  const NAMES = new Set(["Stag", "Hunt", "Stag Hunt", "The Stag Hunt"]);   // the name and the logo's two words stay as they are
  const prefs = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const savePref = (code) => { try { const p = prefs(); p.lang = code; localStorage.setItem(KEY, JSON.stringify(p)); } catch {} };
  const normal = (code) => { code = String(code || "").toLowerCase(); const m = { nb: "no", nn: "no", fil: "tl", iw: "he", in: "id", ji: "yi" }; const b = code.split("-")[0]; return m[b] || b; };

  let lang = "en", cache = {}, busy = null, again = false;
  const seen = new WeakMap();      // text node -> { en, out }
  const seenAttr = new WeakMap();  // element -> { attr: { en, out } }
  // A "unit" is a sentence with links or bold words inside it (<p>Pitch <b>once</b> to …</p>). It goes out whole, with numbered
  // tags (<0>once</0>), so the grammar holds; the same link and bold elements are put back around the translated words.
  const INLINE = new Set(["A", "B", "STRONG", "EM", "I", "SPAN", "SMALL", "SUP", "SUB", "U", "ABBR", "MARK", "S", "Q", "TIME", "BDI"]);
  const VOID = new Set(["BR", "INPUT", "IMG", "SVG", "WBR"]);
  const UNIT_TAGS = new Set(["P", "LI", "H1", "H2", "H3", "H4", "H5", "H6", "DT", "DD", "TD", "TH", "FIGCAPTION", "BLOCKQUOTE", "LABEL", "BUTTON", "A", "SUMMARY", "CAPTION", "LEGEND"]);
  const units = new WeakMap(), unitEls = new Set();
  const englishTitle = document.title;
  const ok = PAGES.test(page);
  const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const unesc = (t) => t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

  function isUnit(el) {
    if (!UNIT_TAGS.has(el.tagName) || !el.firstElementChild || !/\p{L}/u.test(el.textContent) || NAMES.has(el.textContent.trim())) return false;
    for (const d of el.querySelectorAll("*")) {
      const t = d.tagName.toUpperCase();
      if (VOID.has(t) || (t !== "SVG" && d.closest("svg"))) continue;
      // Only words that really sit on the same line: a span styled as its own line is a separate piece.
      if (!INLINE.has(t) || d.matches(SKIP) || !getComputedStyle(d).display.startsWith("inline")) return false;
    }
    return true;
  }
  function tpl(el, list) {
    let s = "";
    for (const c of el.childNodes) {
      if (c.nodeType === 3) s += esc(c.nodeValue);
      else if (c.nodeType === 1) { const k = list.push(c) - 1; s += VOID.has(c.tagName.toUpperCase()) ? `<${k}/>` : `<${k}>${tpl(c, list)}</${k}>`; }
    }
    return s;
  }
  function build(el, rec, t) {
    const toks = t.match(/<\d+\/>|<\d+>|<\/\d+>|[^<]+/g) || [], stack = [el], kids = new Map([[el, []]]);
    for (const tk of toks) {
      let m;
      if ((m = tk.match(/^<(\d+)\/>$/))) { const n = rec.list[m[1]]; if (!n) return false; kids.get(stack.at(-1)).push(n); }
      else if ((m = tk.match(/^<(\d+)>$/))) { const n = rec.list[m[1]]; if (!n || kids.has(n)) return false; kids.get(stack.at(-1)).push(n); kids.set(n, []); stack.push(n); }
      else if ((m = tk.match(/^<\/(\d+)>$/))) { if (stack.at(-1) !== rec.list[m[1]]) return false; stack.pop(); }
      else kids.get(stack.at(-1)).push(document.createTextNode(unesc(tk)));
    }
    if (stack.length !== 1) return false;
    for (const [p, k] of kids) p.replaceChildren(...k);
    return true;
  }

  function nodes(scope) {
    const found = [], out = [], els = [];
    const uw = document.createTreeWalker(scope, NodeFilter.SHOW_ELEMENT, { acceptNode: (el) => (el.matches(SKIP) ? 2 : isUnit(el) ? (found.push(el), 2) : 3) });
    while (uw.nextNode());
    const inUnit = (n) => { for (let p = n.parentElement; p; p = p.parentElement) if (found.includes(p)) return true; return false; };
    const w = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement && !n.parentElement.closest(SKIP) && /\p{L}/u.test(n.nodeValue) && !NAMES.has(n.nodeValue.trim()) && !inUnit(n) ? 1 : 3) });
    for (let n; (n = w.nextNode()); ) out.push(n);
    scope.querySelectorAll?.(ATTRS.map((a) => `[${a}]`).join(",") + ",input[type=submit][value],input[type=button][value]").forEach((el) => { if (!el.closest(SKIP)) els.push(el); });
    return { found, out, els };
  }
  const english = (n) => { const s = seen.get(n); if (!s || n.nodeValue !== s.out) seen.set(n, { en: n.nodeValue, out: null }); return seen.get(n).en; };
  const key = (s) => s.replace(/\s+/g, " ").trim();
  function unitRec(el) {
    let rec = units.get(el); const h = el.innerHTML;
    if (!rec || (h !== rec.enHTML && h !== rec.outHTML)) {
      const list = [], en = tpl(el, list);
      rec = { en, list, enHTML: h, outHTML: null, snap: [[el, [...el.childNodes]], ...list.filter((n) => !VOID.has(n.tagName.toUpperCase())).map((n) => [n, [...n.childNodes]])] };
      units.set(el, rec); unitEls.add(el);
    }
    return rec;
  }

  // Batches go out two at a time; each one shows as soon as it's back. Lines that come back still English (the model
  // was busy) are asked for again, up to three more times, while "Translating…" stays up. A language read before is instant.
  async function fetchMissing(strings, show) {
    let want = [...new Set(strings.filter((s) => !(s in cache)))];
    if (!want.length) return;
    status(true);
    for (let round = 0; round < 4 && want.length; round++) {
      if (round) await new Promise((r) => setTimeout(r, 2500 * round));
      const my = lang, parts = [];
      for (let i = 0; i < want.length; i += 120) parts.push(want.slice(i, i + 120));
      let next = 0;
      const worker = async () => {
        while (next < parts.length) {
          const part = parts[next++]; let map = {};
          try { const r = await fetch("/api/translate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lang, page, strings: part }) }); if (r.ok) map = (await r.json()).map || {}; } catch {}
          if (my !== lang) return;
          for (const s of part) cache[s] = map[s] ?? null;
          show();
        }
      };
      await Promise.all([worker(), worker()]);
      if (my !== lang) return;
      want = want.filter((s) => cache[s] === null);
      if (round < 3) want.forEach((s) => delete cache[s]);
    }
    status(false);
  }
  function status(on) { const el = document.querySelector("#i18n-bar [data-i18n-wait]"); if (el) el.hidden = !on; }

  async function pass() {
    if (lang === "en") return;
    const my = lang, { found, out, els } = nodes(document.body);
    const recs = found.map((el) => [el, unitRec(el)]);
    const items = out.map((n) => [n, english(n)]);
    // Right-to-left languages read arrows the other way: a lone → becomes ← (and back when the page returns to English).
    if (RTL.has(lang)) {
      const aw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (/^\s*[→←]\s*$/.test(n.nodeValue) && !n.parentElement?.closest(SKIP) ? 1 : 3) });
      for (let n; (n = aw.nextNode()); ) { const en = english(n), o = en.replace(/[→←]/, (c) => (c === "→" ? "←" : "→")); if (n.nodeValue !== o) { n.nodeValue = o; seen.get(n).out = o; } }
    }
    const attrs = [];
    for (const el of els) {
      const rec = seenAttr.get(el) || {};
      for (const a of [...ATTRS, "value"]) {
        if (!el.hasAttribute(a) || (a === "value" && el.tagName !== "INPUT")) continue;
        const v = el.getAttribute(a);
        if (!rec[a] || v !== rec[a].out) rec[a] = { en: v, out: null };
        if (/\p{L}/u.test(rec[a].en)) attrs.push([el, a, rec[a]]);
      }
      seenAttr.set(el, rec);
    }
    const show = () => {
      if (my !== lang) return;
      for (const [el, rec] of recs) {
        if (rec.outHTML && el.innerHTML === rec.outHTML) continue;
        const t = cache[key(rec.en)];
        if (t && el.innerHTML === rec.enHTML && build(el, rec, t)) rec.outHTML = el.innerHTML;
      }
      for (const [n, en] of items) {
        const t = cache[key(en)]; if (!t || seen.get(n)?.en !== en) continue;
        const o = en.match(/^\s*/)[0] + t + en.match(/\s*$/)[0];
        if (n.nodeValue !== o) { n.nodeValue = o; seen.get(n).out = o; }
      }
      for (const [el, a, r] of attrs) { const t = cache[key(r.en)]; if (t && el.getAttribute(a) !== t) { el.setAttribute(a, t); r.out = t; } }
      const t = cache[key(englishTitle)]; if (t) document.title = t;
    };
    show();
    await fetchMissing([...recs.map(([, r]) => key(r.en)), ...items.map(([, en]) => key(en)), ...attrs.map(([, , r]) => key(r.en)), key(englishTitle)], show);
  }
  function run() { if (busy) { again = true; return busy; } busy = pass().finally(() => { busy = null; if (again) { again = false; run(); } }); return busy; }

  function restore() {
    for (const el of unitEls) { const rec = units.get(el); if (rec?.outHTML && el.isConnected && el.innerHTML === rec.outHTML) { for (const [p, k] of rec.snap) p.replaceChildren(...k); } if (rec) rec.outHTML = null; }
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode()); ) { const s = seen.get(n); if (s && n.nodeValue === s.out) n.nodeValue = s.en; }
    document.querySelectorAll("*").forEach((el) => { const rec = seenAttr.get(el); if (rec) for (const a in rec) if (rec[a].out && el.getAttribute(a) === rec[a].out) el.setAttribute(a, rec[a].en); });
    document.title = englishTitle;
  }

  function bar() {
    document.getElementById("i18n-bar")?.remove();
    if (lang === "en") return;
    // The Terms, the Privacy Policy and every box a person ticks to agree stay in English (translate="no" on them).
    const legal = /^\/(terms|privacy)\//.test(page);
    const note = legal ? "This page stays in English, the official version." : "Translated by machine from English. The Terms, Privacy Policy and consent boxes stay in English, the official version.";
    document.body.insertAdjacentHTML("afterbegin", `<div id="i18n-bar" class="i18n-bar" role="note"><span>${note}</span> <span data-i18n-wait hidden>Translating…</span> <button type="button" data-i18n-en><span translate="no">English</span></button></div>`);
    document.querySelector("#i18n-bar [data-i18n-en]").onclick = () => set("en");
  }

  //
  // a globe button bottom left, and the site's own language picker (white card, gold line, serif, search box) in place of
  // the device's list. Reading help's Language row opens the same picker. On phones it rises from the bottom.
  const icon = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
  const chev = '<svg class="chev" viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const SORTED = [L[0], ...L.slice(1).sort((a, b) => a[2].localeCompare(b[2]))];
  const fold = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  let pick = null, opener = null, active = -1;
  function globe() {
    document.body.insertAdjacentHTML("beforeend", `<button type="button" id="i18n-globe" translate="no" aria-haspopup="listbox" aria-expanded="false" aria-label="Language">${icon}<span></span>${chev}</button>`);
    document.getElementById("i18n-globe").onclick = (e) => { e.stopPropagation(); pick && !pick.hidden ? close() : open(e.currentTarget); };
    label();
  }
  function build() {
    document.body.insertAdjacentHTML("beforeend", `<div id="i18n-pick" role="dialog" aria-label="Language" hidden>
      <div class="ip-head"><input type="search" placeholder="Search languages" aria-label="Search languages" autocomplete="off" spellcheck="false" aria-controls="i18n-list"></div>
      <ul id="i18n-list" role="listbox" aria-label="Languages" translate="no">${SORTED.map(([c, n, e]) => `<li role="option" id="ip-${c}" data-c="${c}" data-k="${fold(c + " " + n + " " + e)}" aria-selected="false"><span class="n" lang="${c}" dir="auto">${n}</span>${n === e ? "" : `<span class="e">${e}</span>`}</li>`).join("")}</ul>
      <p class="ip-none" hidden>No language found.</p></div>`);
    pick = document.getElementById("i18n-pick");
    const q = pick.querySelector("input"), list = pick.querySelector("ul");
    q.oninput = () => filter(q.value);
    q.onkeydown = (e) => {
      const items = shown();
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); move(items, e.key === "ArrowDown" ? 1 : -1); }
      else if (e.key === "Enter") { e.preventDefault(); if (items[active]) choose(items[active].dataset.c); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(true); }
      else if (e.key === "Tab") close();
    };
    list.onclick = (e) => { const li = e.target.closest("li"); if (li) choose(li.dataset.c); };
    list.onmousemove = (e) => { const li = e.target.closest("li"); if (li) { const items = shown(); mark(items, items.indexOf(li)); } };
    document.addEventListener("pointerdown", (e) => { if (pick && !pick.hidden && !pick.contains(e.target) && !opener?.contains(e.target)) close(); });
    addEventListener("resize", () => { if (pick && !pick.hidden) place(); });
  }
  const shown = () => [...pick.querySelectorAll("li:not([hidden])")];
  function mark(items, i) {
    items.forEach((li) => li.classList.remove("on"));
    active = Math.max(0, Math.min(items.length - 1, i));
    const li = items[active]; if (!li) return;
    li.classList.add("on"); pick.querySelector("input").setAttribute("aria-activedescendant", li.id);
    li.scrollIntoView({ block: "nearest" });
  }
  const move = (items, d) => mark(items, active + d);
  function filter(v) {
    const f = fold(v.trim()); let n = 0;
    pick.querySelectorAll("li").forEach((li) => { const hit = !f || li.dataset.k.includes(f); li.hidden = !hit; n += hit; });
    pick.querySelector(".ip-none").hidden = n > 0;
    mark(shown(), 0);
  }
  function place() {
    if (matchMedia("(max-width: 600px)").matches) { pick.style.cssText = ""; return; }
    const r = opener.getBoundingClientRect(), w = 300, h = Math.min(420, innerHeight - 32);
    if (opener.id === "i18n-globe") { // the corner globe: open beside it, bottoms lined up, never over the corner buttons
      pick.style.cssText = `right:${Math.round(innerWidth - r.left + 12)}px;left:auto;width:280px;bottom:${Math.round(innerHeight - r.bottom)}px;top:auto;max-height:${Math.round(Math.min(400, r.bottom - 24))}px;transform-origin:right bottom`; return;
    }
    const below = innerHeight - r.bottom - 12, above = r.top - 12;
    const left = Math.min(Math.max(12, r.left), innerWidth - w - 12);
    pick.style.cssText = `left:${left}px;width:${w}px;max-height:${Math.min(h, Math.max(below, above))}px;` + (below >= Math.min(h, 360) || below > above ? `top:${r.bottom + 8}px` : `bottom:${innerHeight - r.top + 8}px`);
  }
  function open(from) {
    if (!pick) build();
    opener = from; pick.hidden = false; place();
    opener.setAttribute("aria-expanded", "true");
    const q = pick.querySelector("input"); q.value = ""; filter("");
    pick.querySelectorAll("li").forEach((li) => li.setAttribute("aria-selected", String(li.dataset.c === lang)));
    const items = shown(); mark(items, items.findIndex((li) => li.dataset.c === lang));
    requestAnimationFrame(() => { pick.classList.add("in"); if (!matchMedia("(pointer: coarse)").matches) q.focus(); });
  }
  function close(refocus) {
    if (!pick || pick.hidden) return;
    pick.classList.remove("in"); pick.hidden = true;
    opener?.setAttribute("aria-expanded", "false");
    if (refocus) opener?.focus();
  }
  function choose(code) { close(true); set(code); }
  function label() {
    const name = L.find((x) => x[0] === lang)[1];
    document.querySelectorAll("#i18n-globe span, [data-i18n-current]").forEach((el) => (el.textContent = name));
  }

  function set(code, quiet) {
    code = CODES.has(code) ? code : "en";
    if (!quiet) savePref(code);
    if (code === lang) return;
    const was = lang; lang = code; cache = {};
    if (was !== "en") restore();
    root.lang = code; root.dir = RTL.has(code) ? "rtl" : "ltr";
    if (code === "en") root.removeAttribute("dir");
    bar(); label();
    if (code !== "en") run();
    document.dispatchEvent(new CustomEvent("sh-lang", { detail: code }));
  }

  // Offer the reader's own language once, if they haven't chosen.
  async function offer() {
    const want = (navigator.languages || [navigator.language]).map(normal).find((c) => CODES.has(c));
    if (!want || want === "en" || prefs().lang) return;
    const name = L.find((x) => x[0] === want);
    const q = "Read this site in your language?", yes = "Yes", no = "No, thanks";
    let tq = q, ty = yes, tn = no;
    try {
      const r = await fetch("/api/translate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lang: want, page, strings: [q, yes, no] }) });
      if (r.ok) { const m = (await r.json()).map || {}; tq = m[q] || q; ty = m[yes] || yes; tn = m[no] || no; }
    } catch {}
    if (prefs().lang || lang !== "en") return;
    const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    document.body.insertAdjacentHTML("afterbegin", `<div id="i18n-offer" class="i18n-bar" role="note" translate="no" lang="${want}" dir="${RTL.has(want) ? "rtl" : "ltr"}"><span>${esc(tq)} <b>${esc(name[1])}</b></span> <button type="button" data-y>${esc(ty)}</button><button type="button" data-n>${esc(tn)}</button></div>`);
    const o = document.getElementById("i18n-offer");
    o.querySelector("[data-y]").onclick = () => { o.remove(); set(want); };
    o.querySelector("[data-n]").onclick = () => { o.remove(); savePref("en"); };
  }

  function start() {
    if (!ok) return;
    globe();
    new MutationObserver(() => { if (lang !== "en") { clearTimeout(start.t); start.t = setTimeout(run, 120); } }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    const saved = prefs().lang;
    if (saved && saved !== "en" && CODES.has(saved)) set(saved, true); else offer();
  }

  // The English text behind an element, for studio voices (they speak the server's translation of the English).
  function enText(node) {
    if (node.nodeType === 3) { const r = seen.get(node); return r && node.nodeValue === r.out ? r.en : node.nodeValue; }
    if (node.nodeType !== 1) return "";
    const rec = units.get(node);
    if (rec?.outHTML && node.innerHTML === rec.outHTML) return unesc(rec.en.replace(/<\/?\d+\/?>/g, ""));
    let s = ""; for (const c of node.childNodes) s += enText(c); return s;
  }
  const source = (el) => enText(el).replace(/\s+/g, " ").trim();

  window.SHi18n = { langs: L, rtl: RTL, ok, lang: () => lang, set, source, open, label };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
