// Stag Hunt members app: hash-routed single page app with a live WebSocket connection.
"use strict";

// Utilities
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// Founder seasons show their moon names (Fall 2026 is the Hunter's Moon 2026); same names as public/moons.js.
const MOONS = { Winter: "Wolf Moon", Spring: "Flower Moon", Summer: "Buck Moon", Fall: "Hunter's Moon" };
const moonName = (s) => { const [n, y] = String(s || "").split(" "); return MOONS[n] ? `${MOONS[n]} ${y}` : String(s || ""); };
const linkify = (s) => esc(s).replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
const usd = (cents) => "$" + Math.round((cents || 0) / 100).toLocaleString("en-US");
const date = (s) => new Date(s * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
const ago = (s) => {
  const d = Date.now() / 1000 - s;
  if (d < 60) return "just now"; if (d < 3600) return Math.floor(d / 60) + "m ago"; if (d < 86400) return Math.floor(d / 3600) + "h ago";
  if (d < 86400 * 30) return Math.floor(d / 86400) + "d ago"; return date(s);
};
const firstName = (n) => String(n || "").split(" ")[0];
// A link shown without https:// or a trailing slash
const bareUrl = (u) => String(u || "").replace(/^https?:\/\//, "").replace(/\/$/, "");
const initials = (n) => String(n || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
const avatar = (name, id, size = "") => {
  const ph = id && state.photos && state.photos[id];
  return `<span class="avatar ${size}">${ph ? `<img src="/api/photo/${esc(id)}?v=${ph}" alt="">` : esc(initials(name))}${id && !size ? `<i class="dot${state.online.has(id) ? " on" : ""}" data-dot="${esc(id)}"></i>` : ""}</span>`;
};
async function loadPhotos() {
  try { const { members } = await api("/api/members"); state.photos = Object.fromEntries(members.filter((m) => m.photo_at).map((m) => [m.id, m.photo_at])); } catch {}
}
const fmt1 = (v) => (v == null ? "–" : (Math.round(v * 10) / 10).toString());
const STATUS = { reviewing: "Reviewing", founder_call: "Founder call", invested: "Invested", passed: "Passed", exited: "Exited", dead: "Dead" };
const ROUNDS = ["SAFE", "Convertible note", "Priced round", "Private equity", "Real estate", "Private credit", "Other"];
// Startup rounds get the founder questions; other private deals skip them.
const STARTUP_ROUNDS = ["SAFE", "Convertible note", "Priced round"];
// The ten questions behind every check. Each has what a low, middle and high score looks like,
// so a 7 means the same thing to everyone.
const CATS = [
  { k: "team", t: "Team", q: "Can they execute?", lo: "No relevant experience or proof they ship", mid: "Capable and committed, nothing rare yet", hi: "Lived the problem, rare insight, have shipped before, and good people follow them" },
  { k: "problem", t: "Problem", q: "Is the pain real?", lo: "Nice to have; people shrug", mid: "Real pain for some, but not urgent or costly", hi: "Urgent, frequent and expensive; people already hack together workarounds" },
  { k: "product", t: "Product", q: "Do users care?", lo: "No product or no users yet", mid: "People use it and like it; little proof in behavior", hi: "People pay, use it often, and would be upset to lose it" },
  { k: "market", t: "Market", q: "Is it big enough?", lo: "A niche that tops out small", mid: "Big enough for a good company, not a giant one", hi: "Large and growing; this could be worth $1B or more" },
  { k: "moat", t: "Competition", q: "Can they defend it?", lo: "Crowded; anyone could copy it in months", mid: "Some edge, but it could be competed away", hi: "Rare data, network effects, a license, or know-how that takes years to copy" },
  { k: "money", t: "Business model", q: "How does money flow?", lo: "Unclear who pays or why", mid: "Clear buyer; pricing or margins unproven", hi: "Clear buyer, pricing power, and recurring revenue" },
  { k: "growth", t: "Growth", q: "Can they scale?", lo: "Every customer is won by hand", mid: "Some channels work, but they're costly or unproven", hi: "Repeatable, low-cost ways to win customers, plus word of mouth" },
  { k: "retention", t: "Retention", q: "Will users stay?", lo: "Users try it and leave, or no data yet", mid: "Some stick around; early signs only", hi: "Users stay, use it more over time, and spend more" },
  { k: "timing", t: "Timing", q: "Why now?", lo: "Could have been built ten years ago", mid: "Some tailwind, but no clear shift", hi: "New technology, rules or behavior make this possible now, not before" },
  { k: "endgame", t: "Outcome", q: "How does this end?", lo: "Hard to see a big exit", mid: "A good acquisition is possible", hi: "Big enough to return everything we put in: IPO-scale, or a must-buy for big companies" },
];
// Scores from before the ten questions (out of 50, shown doubled to compare)
const OLD_CATS = [["fmf", "Team fit"], ["market", "Market"], ["scarcity", "Hard to copy"], ["pmf", "Customers"], ["vibe", "Trust"]];
const isTen = (s) => s.team != null;
// Check-size tiers: each member sees deals whose smallest check is at or below theirs
const tierLabel = (t) => {             // $500, $7.5k, $25k, $12,345, $1.5M
  const n = Number(t);
  if (n >= 1e6 && n % 1e5 === 0) return `$${n / 1e6}M`;
  if (n >= 1e3 && n % 100 === 0) return `$${n / 1e3}k`;
  return "$" + n.toLocaleString("en-US");
};
const money = (n) => (n ? Number(n).toLocaleString("en-US") : "");   // 25000 -> "25,000" for inputs
const INVOLVEMENT = { silent: "Silent money", advice: "Advice when asked", hands_on: "Hands-on" };
// Data lists. The same keys and labels as src/index.js.
const SECTORS = { ai: "AI and software", fintech: "Fintech", health: "Health and bio", climate: "Climate and energy", hardware: "Hardware and robotics",
  defense: "Defense and security", consumer: "Consumer", commerce: "Commerce and marketplaces", education: "Education", industrial: "Industrial and logistics",
  real_estate: "Real estate", media: "Media and gaming", other: "Other" };
const STAGES = { idea: "Idea", pre_seed: "Pre-seed", seed: "Seed", series_a: "Series A", later: "Later" };
// Founder facts asked on deals, the same as on founder applications
const REVENUE = { none: "No revenue yet", under_10k: "Under $10K a month", "10k_100k": "$10K to $100K a month", over_100k: "Over $100K a month" };
const YES_NO = { yes: "Yes", no: "No" };
const ynVal = (v) => v === 1 || v === "yes" ? "yes" : v === 0 || v === "no" ? "no" : "";
const REGIONS = { us_northeast: "US Northeast", us_west: "US West", us_south: "US South", us_midwest: "US Midwest", canada: "Canada",
  latam: "Latin America", europe: "Europe", africa: "Africa", asia: "Asia", oceania: "Oceania" };
const PASS_REASONS = { team: "Team", market: "Market", price: "Price", timing: "Timing", not_my_area: "Not my area" };
const INVESTOR_TYPES = { angel: "Angel", scout: "Scout", vc: "VC", operator: "Operator who invests", family_office: "Family office", other: "Other" };
const pick = (name, label, list, val, { req = true, empty = "Choose one", id = "f-" + name } = {}) =>
  `<div><label for="${id}">${label}</label><select id="${id}" name="${name}" ${req ? "required" : ""}><option value="">${empty}</option>${Object.entries(list).map(([k, l]) => `<option value="${k}" ${val === k ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></div>`;
const hiddenPanel = (t) => `<div class="panel"><div class="ph"><h3>${t}</h3></div><div class="pb"><p class="small muted" style="margin:0">Hidden until you make your call, so everyone judges on their own.</p></div></div>`;
// The group's call: how many would invest
const tally = (d) => (d.scores_hidden ? "–" : `${d.yes_count ?? 0}<small>/${d.score_count} yes</small>`);
function band(d) {
  if (d.scores_hidden) return `<span class="pill">Call to see</span>`;
  if (!d.score_count) return `<span class="pill">No calls yet</span>`;
  const share = d.yes_count / d.score_count;
  if (share >= 2 / 3) return `<span class="pill hit">Most would invest</span>`;
  if (share > 1 / 3) return `<span class="pill prom">Split</span>`;
  return `<span class="pill pass">Most would pass</span>`;
}
// The two pills stay together, so a narrow header moves them as one
const callPill = (s) => `<span class="pills">${s.met ? '<span class="pill" title="Has met the founders">Met the team</span>' : ""}<span class="pill ${s.yes ? "hit" : "pass"}">${s.yes ? "Yes" : "No"}</span></span>`;
// A deal still open for calls that you haven't called yet (observers never make calls)
const needsMyCall = (d) => state.me.role !== "observer" && d.poster_id !== state.me.id && !d.i_scored && ["reviewing", "founder_call"].includes(d.status);
const statusPill = (s) => `<span class="pill st-${esc(s)}">${esc(STATUS[s] || s)}</span>`;

async function api(path, body) {
  const opts = body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  const res = await fetch(path, { credentials: "same-origin", ...opts });
  let data = {};
  try { data = await res.json(); } catch {}
  if (res.status === 401) { location.replace("/login"); throw new Error("signed out"); }
  if (!res.ok) throw Object.assign(new Error(data.message || "Something went wrong."), { data, status: res.status });
  return data;
}

function toast(text, href) {
  const t = document.createElement("div");
  t.className = "toast"; t.textContent = text;
  if (href) t.onclick = () => { location.hash = href; t.remove(); };
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 6000);
}

// Our own "are you sure" and "type a value" sheets. The built-in ones (confirm, prompt, alert) never
// appear inside the iPhone app, where they quietly answer "no", so nothing that asks first would work.
function sheet(text, { ok = "Yes", cancel = "Cancel", input = null } = {}) {
  return new Promise((done) => {
    const w = document.createElement("div");
    w.className = "sheetwrap";
    w.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><p>${esc(text)}</p>${input === null ? "" : '<input type="text" class="sheet-in">'}
      <div class="sheet-btns"><button type="button" class="btn ghost" data-a="no">${esc(cancel)}</button><button type="button" class="btn" data-a="yes">${esc(ok)}</button></div></div>`;
    const field = $(".sheet-in", w);
    if (field) field.value = input;
    const prev = document.activeElement;
    const end = (yes) => { removeEventListener("keydown", key, true); w.remove(); try { prev && prev.focus({ preventScroll: true }); } catch {} done(field ? (yes ? field.value : null) : yes); };
    const key = (e) => { if (e.key === "Escape") { e.preventDefault(); end(false); } else if (e.key === "Enter" && (field || e.target === document.body)) { e.preventDefault(); end(true); } };
    w.addEventListener("click", (e) => { const a = e.target.closest("[data-a]"); if (a) end(a.dataset.a === "yes"); else if (e.target === w) end(false); });
    addEventListener("keydown", key, true);
    document.body.appendChild(w);
    if (field) { field.focus(); field.select(); } else $('[data-a="yes"]', w).focus({ preventScroll: true });
  });
}
const ask = (text, ok) => sheet(text, { ok });
const askText = (label, value = "", ok = "Save") => sheet(label, { ok, input: value });

function formData(form) {
  const o = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === "radio") { if (el.checked) o[el.name] = el.value; continue; }
    o[el.name] = el.type === "checkbox" ? el.checked : el.value;
  }
  return o;
}

async function submitting(form, fn) {
  const btn = $("button[type=submit]", form);
  const msg = $(".msg", form);
  if (msg) { msg.textContent = ""; msg.className = "msg err"; }
  if (btn) btn.disabled = true;
  try { await fn(); }
  catch (e) { if (msg) msg.textContent = e.message; else toast(e.message); }
  finally { if (btn) btn.disabled = false; }
}

// State + realtime
const state = { me: null, online: new Set(), wsOk: false, refresh: null };

function connect(attempt = 0) {
  const ws = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/api/ws");
  let ping;
  ws.onopen = () => { state.wsOk = true; attempt = 0; renderMe(); ping = setInterval(() => ws.readyState === 1 && ws.send('{"type":"ping"}'), 25000); };
  ws.onclose = (e) => {
    state.wsOk = false; clearInterval(ping); renderMe();
    if (e.code === 4001) { location.replace("/login"); return; }
    if (e.code === 4002) { location.reload(); return; }   // your role changed
    // Random wait so a crowd that dropped at once (a deploy) doesn't all come back in the same second.
    const wait = Math.min(15000, 1000 * 2 ** attempt);
    setTimeout(() => connect(attempt + 1), wait / 2 + Math.random() * wait);
  };
  ws.onmessage = (e) => {
    let ev; try { ev = JSON.parse(e.data); } catch { return; }
    if (ev.type === "presence") {
      state.online = new Set(ev.online);
      $$("[data-dot]").forEach((d) => d.classList.toggle("on", state.online.has(d.dataset.dot))); return;
    }
    if (ev.type === "deal_posted") {
      if (ev.deal.poster !== state.me.name) toast(`New deal from ${ev.deal.poster}: ${ev.deal.company}`, `#/deals/${ev.deal.id}`);
      state.refresh && state.refresh(ev);
      return;
    }
    if (ev.type === "changed") { state.refresh && state.refresh(ev); }
  };
}

// Shell
const ICONS = {
  // The swan's neck and beak are named so they can move (style.css, icon motion).
  // The Stag List's icon is a standing stag in the same thin line as the others.
  stag: '<path d="M8.4 12c2.6-.6 6.8-.6 9.4 0 1 .2 1.6 1 1.6 2v.8c-3.4.7-7.2.7-10.6 0"/><path d="M9.8 14.9 9.4 21M11.6 15.1V21M16.4 15.1V21M18.6 14.9l.4 6.1"/><path d="M8.4 12 7.2 8.4"/><path d="M7.2 8.4c-.9-.2-2.2.2-3.4 1.2.5.6 1.3.8 2.2.6l2-.5"/><path d="M7.2 8.4c-.4-1.8-.4-3.4.2-5M7.3 5.2 5.4 3.6M7.4 3.4 8.8 2.2M7.5 6.4l2-.9"/><path d="M19.4 12.6l1.3-1"/>',
  swan: '<path class="i-beak" d="M2.8 7.4 5.3 6"/><path class="i-neck" d="M5.3 6c.8-2 3.9-2.1 4.4.2.5 2.4-2.7 4-2.7 7 0 1 .3 1.8.8 2.4"/><path d="M3.6 14.8c1 3.4 4.3 5.4 8.4 5.4 5 0 8.4-3 9.2-8.6-2.9 1.9-6.3 2.5-9.9 1.7"/>',
  home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>',
  deals: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  members: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 4.5a3 3 0 0 1 0 6M18 14c2 .7 3 2.6 3 6"/>',
  hunts: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  nom: '<path d="M12 4v16M4 12h16"/><circle cx="12" cy="12" r="9"/>',
  book: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/>',
  admin: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>',
  inbox: '<path d="M4 13 6.5 5h11L20 13v6H4z"/><path d="M4 13h5l1 2h4l1-2h5"/>',
  chart: '<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
  trend: '<path d="M4 20h16"/><path d="M5 15.5 9.5 11l3 2.5L19 7"/><path d="M15 7h4v4"/>',
  more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.8"/><circle cx="12" cy="17" r=".6" fill="currentColor"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[k]}</svg>`;

// The Stag List is open to every member. The server already limits it: people's names only for
// you and people who share a hunt with you, company names only for deals you could open, hunt names for everyone.
const seesSwans = () => !(state.me.role === "observer" && !state.me.demo);
const currentPath = () => location.hash.split("?")[0] || "#/";
const onDeals = (cur) => cur === "#/" || cur === "" || cur === "#/deals" || /^#\/deals\/[0-9a-f-]{36}/.test(cur);
function renderNav() {
  const cur = currentPath();
  const items = [
    ["#/deals", "deals", "Deals"], ["#/deals/new", "plus", "Share a deal"], ["#/inbound", "inbox", "Applications"],
    // What members use daily first, the two "Soon" items together at the end.
    "-", ["#/hunts", "hunts", "Hunts"], ["#/history", "chart", "Your record"], ...(seesSwans() ? [["#/stags", "stag", "Stag List", '<span class="navsoon">Soon</span>']] : []),
    ["#/data", "trend", "Data", '<span class="navsoon">Soon</span>'],   // Stag Hunt Data, not open yet
  ];
  if (state.me.role === "admin") items.push(["#/admin", "admin", "Admin"]);
  $("#nav").innerHTML = items.map((it) => {
    if (it === "-") return '<div class="sep"></div>';
    const [href, ic, label, tag = ""] = it;
    const on = href === "#/" ? cur === "#/" || cur === "" : href === "#/deals" ? onDeals(cur) : cur.startsWith(href);
    return `<a href="${href}" class="${on ? "on" : ""}">${icon(ic)}${label}${tag}</a>`;
  }).join("") + `<div class="sep"></div><a href="#/help" class="nav-help ${cur.startsWith("#/help") ? "on" : ""}">${icon("help")}Help</a><a href="/" class="nav-site" title="The public site: how it works, pricing, the paper">${icon("book")}Stag Hunt site</a><a href="#/profile" class="nav-profile ${cur.startsWith("#/profile") ? "on" : ""}">${icon("user")}Profile</a>`;
  renderTabbar();
}
function renderTabbar() {
  const bar = document.getElementById("tabbar"); if (!bar) return;
  const cur = currentPath();
  const t = (href, ic, label, on, extra = "") => `<a href="${href}" class="${on ? "on" : ""}">${icon(ic)}<span>${label}</span>${extra}</a>`;
  bar.innerHTML =
    t("#/deals", "deals", "Deals", onDeals(cur)) +
    t("#/inbound", "inbox", "Applications", cur.startsWith("#/inbound")) +
    `<a href="#/deals/new" class="share ${cur === "#/deals/new" ? "on" : ""}" aria-label="Share a deal"><span class="ic">${icon("plus")}</span><span>Share</span></a>` +
    t("#/hunts", "hunts", "Hunts", /^#\/(hunts|members)/.test(cur)) +
    `<button type="button" id="more" class="${/^#\/(admin|profile|history|help|stags|data)/.test(cur) ? "on" : ""}">${icon("more")}<span>More</span></button>`;
  bar.querySelector("#more").onclick = () => $("#app").classList.toggle("menu");
  bar.querySelectorAll("a.on").forEach((a) => a.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" })));
}
function renderMe() {
  if (!state.me) return;
  $("#me").innerHTML = `<a href="#/profile">${esc(state.me.name)}</a>
    <span class="conn"><i class="dot ${state.wsOk ? "on" : ""}"></i>${state.wsOk ? "Live" : "Reconnecting…"}</span>
    ${viewSwitch()}
    <div class="melinks"><a href="/terms/" target="_blank">Terms</a><a href="/privacy/" target="_blank">Privacy</a></div>`;
  $("#me").querySelectorAll("[data-view]").forEach((b) => (b.onclick = () => switchView(b.dataset.view)));
}
// An admin can see the app exactly as a member does, and switch back. Only real admins get the switch.
// The server enforces it (POST /api/me/view sets a cookie; in member view every admin check answers no).
function viewSwitch() {
  if (!state.me.is_admin) return "";
  const v = state.me.view === "member" ? "member" : "admin";
  const b = (k, label) => `<button type="button" data-view="${k}" aria-pressed="${v === k}" class="${v === k ? "on" : ""}">${label}</button>`;
  return `<div class="viewsw"><span>View as</span><div class="seg" role="group" aria-label="View as">${b("admin", "Admin")}${b("member", "Member")}</div></div>`;
}
async function switchView(as) {
  if (as === (state.me.view || "admin")) return;
  try { await api("/api/me/view", { as }); } catch (e) { toast(e.message); return; }
  location.hash = "#/"; location.reload();
}

// Router
const routes = [
  [/^#?\/?$/, viewDeals],   // No Home page; Deals is the first page
  [/^#\/(chat|playbook)$/, () => { location.replace("#/"); }],
  [/^#\/deals$/, viewDeals],
  [/^#\/deals\/new$/, () => viewDealForm()],
  [/^#\/record$/, viewRecord],
  [/^#\/inbound$/, viewInbound],
  [/^#\/inbound\/([0-9a-f-]{36})$/, (m) => viewApplication(m[1])],
  [/^#\/deals\/([0-9a-f-]{36})\/edit$/, (m) => viewDealForm(m[1])],
  [/^#\/deals\/([0-9a-f-]{36})$/, (m) => viewDeal(m[1])],
  [/^#\/members(\?.*)?$/, () => { location.replace("#/hunts"); }],   // Old Members links go to Hunts; each hunt's page has the record
  [/^#\/members\/([0-9a-z-]{8,40})$/, (m) => viewMember(m[1])],
  [/^#\/hunts$/, viewHunts],
  [/^#\/hunts\/([0-9a-f-]{36})$/, (m, seq) => viewHunt(m[1], seq)],
  [/^#\/admin$/, viewAdmin],
  [/^#\/profile$/, viewProfile],
  [/^#\/history$/, viewHistory],
  [/^#\/stags$/, (m, seq) => (seesSwans() ? viewStags(m, seq) : (location.hash = "#/"))],
  [/^#\/help$/, viewHelp],
  [/^#\/data$/, viewData],
];
let renderSeq = 0;
let lastPath = null;
async function router() {
  const seq = ++renderSeq;
  const path = location.hash.split("?")[0].replace(/#(score|hunt|lookback)$/, "");
  state.refresh = null;
  if (window.shDashStop) window.shDashStop();   // the Data page's sample dashboard, if it was open
  $("#app").classList.remove("menu");
  const view = $("#view");
  const moved = path !== lastPath; lastPath = path;   // a new page arrives; a live refresh of the same page doesn't
  view.className = "view";
  renderNav();
  for (const [re, fn] of routes) {
    const m = (path || "#/").match(re);
    if (m) {
      try { await fn(m, seq); } catch (e) { if (seq === renderSeq) view.innerHTML = `<div class="panel">${emptyState("Not available", esc(e.message), '<a class="btn sm ghost" href="#/deals">Go to Deals</a>')}</div>`; }
      if (moved && seq === renderSeq) { view.classList.add("enter"); setTimeout(() => seq === renderSeq && view.classList.remove("enter"), 900); window.scrollTo(0, 0); }
      return;
    }
  }
  view.innerHTML = `<div class="panel">${emptyState("Page not found", "The link may be old, or the page may have moved.", '<a class="btn sm ghost" href="#/deals">Go to Deals</a>')}</div>`;
}
const query = () => new URLSearchParams(location.hash.split("?")[1] || "");
function live(fn, filter) { // re-render the current view when relevant data changes (debounced)
  let t;
  // A small random wait spreads the reload: one change reaches every open app at once.
  state.refresh = (ev) => { if (filter && !filter(ev)) return; clearTimeout(t); t = setTimeout(fn, 250 + Math.random() * 750); };
}

// Add to home screen
// Opened from the home screen, Stag Hunt runs full screen like an app.
let installPrompt = null;   // Chrome and Android hand over an install prompt to show when we choose
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installPrompt = e; });
addEventListener("appinstalled", () => { installPrompt = null; $("#installbanner")?.remove(); });
// Once Apple approves the iPhone app, put its App Store link here and iPhones are offered the app instead.
const APP_STORE_URL = "";
const SHARE_ICON = '<svg class="ios-share" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Share" focusable="false"><path d="M12 15V3M8 7l4-4 4 4"/><path d="M6 11H5v10h14V11h-1"/></svg>';
function showInstall() {
  const box = $("#installbanner"); if (!box) return;
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  let skipped = false; try { skipped = localStorage.getItem("sh-install-skip") === "1"; } catch {}
  const ios = /iPhone|iPad/.test(navigator.userAgent);
  const inApp = /StagHuntApp/.test(navigator.userAgent);   // already inside the iPhone app
  if (inApp || standalone || skipped || !(ios || installPrompt)) return;
  box.className = "notice row between";
  if (ios && APP_STORE_URL) {
    box.innerHTML = `<span><b>Stag Hunt is on the App Store.</b> Get the iPhone app.</span>
      <span class="row"><a class="btn sm" href="${APP_STORE_URL}">Get it</a><button class="link small" id="installhide">Not now</button></span>`;
  } else {
    box.innerHTML = `<span><b>Put Stag Hunt on your home screen.</b> ${ios ? `Tap ${SHARE_ICON} Share, then <b>Add to Home Screen</b>.` : "It opens like an app."}</span>
      <span class="row">${ios ? "" : '<button class="btn sm" id="installgo">Add it</button>'}<button class="link small" id="installhide">${ios ? "Got it" : "Not now"}</button></span>`;
  }
  box.hidden = false;
  $("#installhide").onclick = () => { try { localStorage.setItem("sh-install-skip", "1"); } catch {} box.remove(); };
  $("#installgo")?.addEventListener("click", async () => { installPrompt.prompt(); const r = await installPrompt.userChoice; installPrompt = null; if (r.outcome === "accepted") box.remove(); });
}

// Home

// Deals is the first page. Its top holds
// getting started, the Face ID / install offer, and reminders (log an investment, how did it turn out). "Waiting for your call" is already Deals' "Needs my call" filter.
function homeBits(o) {
  const observer = state.me.role === "observer";
  const pkBanner = `<div class="notice row between" id="pkbanner" hidden><span><b>Sign in with ${Passkey.name} next time.</b> One touch, no email.</span><span class="row"><button class="btn sm" id="pkset">Turn it on</button><button class="link small" id="pkhide">Not now</button></span></div><div id="installbanner" hidden></div>`;
  const n = o.nudges || {};
  const me = state.me, starting = me.role === "member" && (!dealsOpen() || !me.tier);
  const step = (done, title, line, act = "") => `<li class="${done ? "done" : ""}"><span class="mk" aria-hidden="true"></span><div class="grow"><b>${title}</b><span>${line}</span></div>${done ? "" : act}</li>`;
  const steps = starting ? [
    step(me.accredited != null, "Investor statement", me.accredited == null ? "It takes a minute." : "Done. You can update it any time in your profile.", '<button class="btn sm ghost" type="button" data-statement>Start</button>'),
    step(!!me.tier, "Your check size", me.tier ? "Done. You'll see deals that fit it." : "So you only see deals you could invest in.", '<a class="btn sm ghost" href="#/profile">Set it</a>'),
    step(dealsOpen(), "Deals open", dealsOpen() ? "You're in." : me.accredited === "none" ? "Deals are for accredited investors. You can still bring deals and start hunts." : `On ${dealsOpenOn()}. The 30-day wait keeps founders' rounds private.`),
  ] : [];
  const startCard = starting ? `<div class="panel startcard"><div class="ph"><h3>Getting started</h3><span class="small muted"><a href="#/help" class="helplink">Need help?</a> · ${steps.filter((x) => x.startsWith('<li class="done"')).length} of ${steps.length} done</span></div><ol class="steps">${steps.join("")}</ol></div>` : "";
  const nudges = [
    ...(n.locked_open || []).map((d) => `<div class="notice nudge"><b>You're locked in on ${esc(d.company)}.</b> <a href="#/deals/${d.id}#hunt">Log your investment</a> when it's done.</div>`),
    ...(n.look_back || []).map((d) => `<div class="notice nudge">It's been six months since <b>${esc(d.company)}</b>. <a href="#/deals/${d.id}#lookback">How did it turn out?</a></div>`),
    ...(n.to_confirm || []).map((d) => `<div class="notice nudge">Someone reported how <b>${esc(d.company)}</b> turned out. <a href="#/deals/${d.id}#lookback">Is it right?</a></div>`),
  ].join("");
  return {
    top: observer ? '<div class="notice">You\'re an observer. You can read everything, members see you listed as an observer, and you can\'t post or make calls.</div>' : `${pkBanner}${nudges}${startCard ? `<div style="margin-bottom:18px">${startCard}</div>` : ""}`,
    bottom: "",
    async after(seq) {
      $("#pkset")?.addEventListener("click", async () => { try { await Passkey.setUp(); $("#pkbanner").remove(); toast(`Done. Next time, sign in with ${Passkey.name}.`); } catch (e) { toast(e.message); } });
      $("#pkhide")?.addEventListener("click", () => { Passkey.skip(); $("#pkbanner").remove(); showInstall(); });
      if ($("#pkbanner")) {
        const offerPk = !Passkey.here() && !Passkey.skipped() && (await Passkey.available());
        if (seq !== renderSeq) return;
        if (offerPk) $("#pkbanner").hidden = false; else showInstall();
      }
    },
  };
}

// Deals list (the tracker)
async function viewDeals(_, seq) {
  const inHunt = query().get("hunt");
  const [all, o] = await Promise.all([api("/api/deals"), inHunt ? null : api("/api/overview").catch(() => null)]);
  const deals = all.deals.filter((d) => !inHunt || d.home_hunt === inHunt);
  if (seq !== renderSeq) return;
  const bits = o ? homeBits(o) : { top: "", bottom: "", after() {} };
  const huntTitle = inHunt && deals.length ? deals[0].hunt_name : "";
  // Open on the deals that need you, if any; "All" is one tap away
  let filter = query().get("status") || (deals.some(needsMyCall) ? "unscored" : "all"), sort = { k: "created_at", dir: -1 };
  const v = $("#view");
  const counts = deals.reduce((a, d) => ((a[d.status] = (a[d.status] || 0) + 1), a), {});
  function draw() {
    let rows = deals.filter((d) => filter === "all" || (filter === "unscored" ? needsMyCall(d) : d.status === filter));
    rows = rows.sort((a, b) => ((a[sort.k] ?? -1) > (b[sort.k] ?? -1) ? 1 : -1) * sort.dir);
    const th = (k, label, cls = "") => `<th class="sort ${cls}" data-k="${k}">${label}${sort.k === k ? (sort.dir > 0 ? " ↑" : " ↓") : ""}</th>`;
    $("#dlist").innerHTML = `
      <div class="filters">${[["all", "All", deals.length], ...(state.me.role === "observer" ? [] : [["unscored", "Needs my call", deals.filter(needsMyCall).length]]), ...Object.keys(STATUS).filter((s) => counts[s]).map((s) => [s, STATUS[s], counts[s]])]
        .map(([k, l, n]) => `<button data-f="${k}" class="${filter === k ? "on" : ""}">${l} · ${n}</button>`).join("")}</div>
      ${rows.length ? `<div class="dealcards">${rows.map((d) => `
        <a class="dealcard" href="#/deals/${d.id}">
          <div class="row between" style="flex-wrap:nowrap"><b class="dc-co">${esc(d.company)}</b>${statusPill(d.status)}</div>
          <div class="dc-one">${esc(d.one_liner)}</div>
          <div class="row between dc-foot"><span><span class="score">${tally(d)}</span> ${band(d)}</span>${needsMyCall(d) ? '<span class="pill">Your call</span>' : ""}</div>
          <div class="dc-meta">${esc(d.poster_name)} · ${date(d.created_at)} · ${esc(d.round_type)}${d.investor_count ? ` · ${d.investor_count} invested` : ""}</div>
        </a>`).join("")}</div><div class="tablewrap"><table><thead><tr>
        ${th("company", "Company")}${th("created_at", "Shared")}${th("round_type", "Round")}${th("yes_count", "Yes", "num")}<th>Signal</th>${th("investor_count", "Investors", "num")}${th("invested_cents", "Invested", "num")}${th("status", "Status")}
        </tr></thead><tbody>${rows.map((d) => `
        <tr class="click" data-id="${d.id}">
          <td><div class="co">${esc(d.company)} ${needsMyCall(d) ? '<span class="pill" title="You haven\'t made your call yet">Your call</span>' : ""}</div><div class="sub">${esc(d.one_liner)}</div></td>
          <td><div>${esc(d.poster_name)}</div><div class="sub">${date(d.created_at)}</div></td>
          <td><div>${esc(d.round_type)}</div><div class="sub">${esc([d.valuation_cap && (STARTUP_ROUNDS.includes(d.round_type) ? "Cap " : "Terms: ") + d.valuation_cap, d.raise_amount && "Raising " + d.raise_amount].filter(Boolean).join(" · "))}</div></td>
          <td class="num"><span class="score">${tally(d)}</span><div class="sub">${d.score_count} call${d.score_count === 1 ? "" : "s"}</div></td>
          <td>${band(d)}</td>
          <td class="num">${d.investor_count}</td>
          <td class="num">${d.invested_cents ? usd(d.invested_cents) : "–"}</td>
          <td>${statusPill(d.status)}</td></tr>`).join("")}</tbody></table></div>`
        : `<div class="panel">${deals.length ? emptyState("Nothing here", "No deals match this filter.") : noDealsYet(state.me.role === "observer")}</div>`}`;
    $$("[data-f]", v).forEach((b) => (b.onclick = () => { filter = b.dataset.f; history.replaceState(null, "", "#/deals?status=" + filter); draw(); }));
    $$("th.sort", v).forEach((h) => (h.onclick = () => { sort = { k: h.dataset.k, dir: sort.k === h.dataset.k ? -sort.dir : h.dataset.k === "company" ? 1 : -1 }; draw(); }));
    $$("tr[data-id]", v).forEach((r) => (r.onclick = () => (location.hash = "#/deals/" + r.dataset.id)));
  }
  v.innerHTML = `
      <div class="pagehead"><div><h1>Deals</h1>${inHunt ? `<div class="small muted">${esc(huntTitle || "This hunt")} · <a href="#/deals">All hunts</a></div>` : ""}</div>
        <div class="row">${tourBtn("deals")}${dealsOpen() ? '<a class="btn ghost hide-sm" href="/api/export.csv">Export to spreadsheet</a>' : ""}</div></div>
      ${bits.top}
      ${dealGate()}
      <div id="dlist"></div>
      ${bits.bottom}`;
  draw();
  bits.after(seq);
  wireTour("deals", seq);
  live(() => router(), (ev) => ev.type === "deal_posted" || ev.what === "deal");
}

// Scorecard form
// Your call on a deal: would you invest, yes or no, and why, and have you met them already.
// Whoever brings the deal knows the founders, so their form skips that question. The ten questions are optional.
function scorecardHtml(poster = false) {
  return `<div class="scorecard">
    <div class="yesno"><label><input type="radio" name="yes" value="yes" required><span>${poster ? "Yes, I'd back them" : "Yes"}</span></label><label><input type="radio" name="yes" value="no"><span>${poster ? "No, just passing it on" : "No"}</span></label></div>
    ${poster ? "" : `<div class="q small met-q">Have you met the founders?</div>
    <div class="yesno"><label><input type="radio" name="met" value="yes" required><span>I've met them</span></label><label><input type="radio" name="met" value="no"><span>Not yet</span></label></div>`}
    ${poster ? "" : `<div class="passwhy" hidden><div class="q small">Main reason for the no? <span class="faint">(optional)</span></div>
    <div class="yesno three">${Object.entries(PASS_REASONS).map(([k, l]) => `<label><input type="radio" name="pass_reason" value="${k}"><span>${l}</span></label>`).join("")}</div></div>`}
    <textarea class="why" name="why" required maxlength="300" rows="1" placeholder="Why? One line is enough"></textarea>
    <p class="small muted sc-rule">Your call locks when you submit, and you see everyone else's only after. Every yes and no teaches the group what you back.</p>
    <details class="tenq"><summary class="small">Add the ten questions behind every check (optional)</summary>
    <p class="small muted sc-rule">Score all ten or none. Score what you can see, not what you hope: no evidence yet means 3 or less.</p>
    ${CATS.map((c, i) => `
    <div class="scrow">
      <div><div class="t">${i + 1}. ${c.t}</div><div class="q">${c.q}</div></div>
      <input type="number" name="${c.k}" min="0" max="10" step="1" aria-label="${c.t} score, 0 to 10" placeholder="0–10">
      <div class="anch"><div><b>0–3</b> ${c.lo}</div><div><b>4–6</b> ${c.mid}</div><div><b>7–10</b> ${c.hi}</div></div>
      <textarea class="why" name="${c.k}_why" maxlength="300" rows="1" placeholder="What did you see? (optional)"></textarea>
    </div>`).join("")}
    <div class="total"><span class="mono small">Your total</span><span><b class="score" data-total>–</b></span></div></details></div>`;
}
// One member's call, read-only: yes or no, why, and their ten scores if they gave them
function scoreReasons(s) {
  const rows = isTen(s) ? CATS.map((c) => [c.t, s[c.k], s[c.k + "_why"]]) : OLD_CATS.filter(([k]) => s[k] != null).map(([k, t]) => [t, s[k], s[k + "_why"]]);
  return `${s.why ? `<div class="callwhy">${esc(s.why)}</div>` : ""}${rows.length ? `<div class="reasons">${rows.map(([t, v, why]) => `<div><b>${t}</b> ${v}${why ? ` · ${esc(why)}` : ""}</div>`).join("")}${isTen(s) ? "" : '<div class="small faint">Scored on the old five questions before yes or no.</div>'}</div>` : ""}`;
}
// The group's spread on each question, from ten-question scores
function groupBars(scores) {
  const ten = scores.filter(isTen);
  if (!ten.length) return '<div class="small muted">No scores on the ten questions yet.</div>';
  let split = null;
  const rows = CATS.map((c) => {
    const v = ten.map((s) => s[c.k]), lo = Math.min(...v), hi = Math.max(...v), avg = v.reduce((a, x) => a + x, 0) / v.length;
    if (ten.length > 1 && hi - lo >= 4 && (!split || hi - lo > split.hi - split.lo)) split = { t: c.t, lo, hi };
    return `<div class="bar"><span>${c.t}</span><span class="track"><span class="range" style="left:${lo * 10}%;width:${(hi - lo) * 10}%"></span><span class="fill" style="width:${avg * 10}%"></span></span><span class="mono small" style="text-align:right" title="Lowest to highest: ${lo} to ${hi}">${fmt1(avg)}</span></div>`;
  }).join("");
  return rows + (split ? `<div class="notice split">The group is most split on <b>${split.t}</b>: scores run from ${split.lo} to ${split.hi}. Worth asking about on the call.</div>` : "");
}
function wireScorecard(form) {
  // One line on why: Enter doesn't start a new line
  $$("textarea.why", form).forEach((t) => t.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) e.preventDefault(); }));
  const upd = () => {
    const vals = CATS.map((c) => form.elements[c.k].value).filter((v) => v !== "");
    const sum = CATS.reduce((a, c) => a + (Number(form.elements[c.k].value) || 0), 0);
    $("[data-total]", form).innerHTML = vals.length === CATS.length ? `${sum}<small>/100</small>` : "–";
    // Started the ten questions? Then all ten are needed.
    CATS.forEach((c) => (form.elements[c.k].required = vals.length > 0));
  };
  CATS.forEach((c) => form.elements[c.k].addEventListener("input", upd));
  upd();
  // The pass reason shows only on a no
  const pw = $(".passwhy", form);
  if (pw) form.addEventListener("change", (e) => { if (e.target.name === "yes") pw.hidden = e.target.value !== "no"; });
}
const scoreFromForm = (o) => {
  const ten = CATS.some((c) => o[c.k] !== "");
  return { yes: o.yes === "yes", met: o.met === "yes", why: o.why, pass_reason: o.yes === "no" ? o.pass_reason || null : null, ...(ten ? Object.fromEntries(CATS.flatMap((c) => [[c.k, Number(o[c.k])], [c.k + "_why", o[c.k + "_why"]]])) : {}) };
};

// Post / edit deal
async function viewDealForm(id) {
  // Sharing needs the investor statement first; the server holds the same rule.
  if (!id && state.me.accredited == null && state.me.role !== "admin") {
    $("#view").innerHTML = `<div class="pagehead"><div><h1>Share a deal</h1></div></div><div class="panel">${emptyState("Make your investor statement first", "It takes a minute. Then you can share deals.", '<button class="btn sm" type="button" data-statement>Start</button>')}</div>`;
    return;
  }
  let d = {};
  if (id) { const r = await api("/api/deals/" + id); d = r.deal; if (!r.can_edit) throw new Error("Only the member who shared it or an admin can edit this deal."); }
  let rd = null; // a draft from a recorded founder call
  if (!id) { try { rd = JSON.parse(sessionStorage.getItem("recDraft") || "null"); } catch {} if (rd) d = { ...rd.draft }; }
  let app = null; // a founder application this member took the call on
  const fromApp = !id && query().get("from");
  if (fromApp) {
    const r = await api("/api/inbound/" + fromApp); app = r.application;
    if (!r.mine || app.status !== "claimed") throw new Error("Take the call on this application before sharing it.");
    rd = null;
    d = { ...app, sector_key: Object.keys(SECTORS).find((k) => SECTORS[k] === app.sector) || "", disclosure: "", how_found: `${app.founder_name} applied through staghunts.com. I took the call.`,
      materials: JSON.stringify([app.video_url && { label: "Founder video", url: app.video_url }, app.deck_url && { label: "Pitch deck", url: app.deck_url }].filter(Boolean)) };
  }
  const hunts = id ? [] : (await api("/api/hunts")).hunts;
  // No hunt yet: name a hunt and add emails. That saves a new
  // hunt you lead and invites them; the deal shows to each person once they join. Nobody sees it by default.
  const v = $("#view");
  const f = (name, label, opts = {}) => `<div><label for="f-${name}">${label}</label>${opts.area
    ? `<textarea id="f-${name}" name="${name}" ${opts.req ? "required" : ""} maxlength="${opts.max || 1000}" placeholder="${esc(opts.ph || "")}">${esc(d[name] || "")}</textarea>`
    : `<input id="f-${name}" name="${name}" ${opts.req ? "required" : ""} maxlength="${opts.max || 120}" placeholder="${esc(opts.ph || "")}" value="${esc(d[name] || "")}">`}
    ${opts.hint ? `<div class="hint">${opts.hint}</div>` : ""}</div>`;
  v.innerHTML = `
    <div class="pagehead"><div><h1>${id ? esc(d.company) : "Share a deal"}</h1>${id ? "" : '<div class="small muted">Share only a deal you\'ve invested in, or are investing in, with your own money. Your hunt sees what you already backed and decides whether to join you.</div>'}</div>${id ? "" : tourBtn("share")}</div>
    ${!id && !rd && !app ? `<a class="rec-cta" href="#/record"><span class="ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" focusable="false"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></span><span class="tx"><b>Or let the founder pitch it out loud</b><span>Send them a link, or record the call in person. AI drafts the deal for you to check.</span></span><span class="go">Start →</span></a>` : ""}
    <form id="dealform" class="stack-lg" style="max-width:760px">
      ${app ? `<div class="notice"><p style="margin:0"><b>From ${esc(app.founder_name)}'s application.</b> Their answers are filled in. Check them against what you heard on the call, say how the call went under How did you find it, then make your own call. The deal will show that the founder applied.</p></div>` : ""}
      ${rd ? (() => {
        const missing = [["company", "the company name"], ["one_liner", "what they do"], ["customers", "who pays"], ["traction", "the numbers so far"], ["acquisition", "how they get customers"], ["competition", "the competition"], ["end_state", "what they'd own"], ["flywheel", "how growth builds on itself"], ["next_goal", "their next goal"], ["blocker", "what's blocking it"]].filter(([k]) => !d[k]).map(([, l]) => l);
        return `<div class="notice rec-draft"><p><b>Drafted by AI from ${rd.link ? `${esc(rd.founder || "the founder")}'s recorded pitch` : "your recorded call"}.</b> It can mishear names and numbers, so check every answer before you share the deal.${missing.length ? ` Didn't hear: ${missing.join(", ")}. Fill those in yourself.` : ""}${rd.gaps ? ` ${rd.gaps} minute${rd.gaps > 1 ? "s" : ""} of audio didn't upload, so parts of the call may be missing.` : ""}${rd.truncated ? " The call was long, so only about the first hour was read." : ""}</p>
          <p>The deal will say its answers were drafted by AI from a recorded call and checked by you.</p>
          <details><summary class="small">Transcript (only you can see this; deleted when you share the deal)</summary><div class="rec-transcript">${esc(rd.transcript || "")}</div></details>
          <div class="rec-fill"><button class="btn sm" type="button" id="fill-rec">Fill in the rest from the ${rd.link ? "pitch" : "call"}</button>
            <span class="small">Fills every empty box the conversation answers, including how you found it. Your call stays yours.</span></div>
          <button class="link small" type="button" id="discard-rec">Discard the draft and delete the transcript</button></div>`; })()
      : ""}
      <div class="panel"><div class="ph"><h3>What's the company?</h3></div><div class="pb">
        <div class="grid2"><div><label for="f-round_type">Type of deal</label><select id="f-round_type" name="round_type" required>
          ${[...ROUNDS, ...(d.round_type && !ROUNDS.includes(d.round_type) ? [d.round_type] : [])].map((r) => `<option ${d.round_type === r ? "selected" : ""}>${esc(r)}</option>`).join("")}</select></div><div class="hint" style="align-self:end">Startup rounds ask about the founders. Other private deals skip those questions.</div></div>
        <div class="grid2">${f("company", "Company name", { req: true, ph: "Acme Robotics" })}${f("website", "Website (optional)", { ph: "acme.com", max: 300 })}</div>
        ${f("one_liner", "What do they do?", { req: true, max: 400, ph: "Explain it like you would to a friend" })}
        <div class="grid3">${pick("sector_key", "What space are they in?", SECTORS, d.sector_key)}${pick("stage", "What stage?", STAGES, d.stage)}${pick("region", "Where are they based?", REGIONS, d.region)}</div>
        ${f("sector", "In a few words (optional)", { ph: "Payroll for clinics, grid batteries…", max: 80 })}
      </div></div>
      <div class="panel su"><div class="ph"><h3>Who are the founders?</h3></div><div class="pb">
        <div class="grid2">${pick("technical", "Is a founder technical?", YES_NO, ynVal(d.technical))}${pick("repeat_founder", "Has a founder started a company before?", YES_NO, ynVal(d.repeat_founder))}</div>
        <div class="grid2">${f("years_in_field", "Years working in this field", { req: true, max: 2, ph: "6" })}${f("school", "University (optional)", { ph: "Where they studied, if anywhere" })}</div>
      </div></div>
      <div class="panel su"><div class="ph"><h3>Where is it today?</h3></div><div class="pb">
        <p class="small" style="margin-top:-2px">The facts behind the ten questions. Get numbers where you can. "None yet" is a fine answer.</p>
        <div class="grid2">${pick("revenue", "Revenue today", REVENUE, d.revenue)}<div></div></div>
        ${f("customers", "Who pays, and how much?", { area: true, req: !id, max: 400, ph: "Clinics pay $400 a month. Or: no one yet, we start charging in March" })}
        ${f("traction", "The numbers so far", { area: true, req: !id, max: 400, ph: "Paying customers, revenue, users, monthly growth, and how many come back" })}
        ${f("acquisition", "How do they get customers?", { area: true, req: !id, max: 400, ph: "Where the last ten came from, and what each one cost" })}
        ${f("competition", "Who else solves this, and why do they win?", { area: true, req: !id, max: 400, ph: "Include what customers do today instead" })}
      </div></div>
      <div class="panel su"><div class="ph"><h3>Where is it going?</h3></div><div class="pb">
        <p class="small" style="margin-top:-2px">Ask the founder and use their words. Save your own opinion for your yes or no.</p>
        ${f("end_state", "If they win, what do they own?", { area: true, req: !id, max: 300, ph: "Be specific: every small-business payroll in Latin America" })}
        ${f("flywheel", "What makes growth easier as they grow?", { area: true, req: !id, max: 300, ph: "For example: more drivers mean shorter waits, which bring more riders. \"Not yet\" is a fine answer." })}
        ${f("next_goal", "What's their next goal?", { req: !id, max: 300, ph: "The milestone they're chasing now: 10 paying hospitals" })}
        ${f("blocker", "What's blocking it?", { req: !id, max: 300, ph: "The one thing standing between them and that goal" })}
      </div></div>
      <div class="panel"><div class="ph"><h3>What's the deal?</h3></div><div class="pb">
        <div class="grid2">${f("raise_amount", "How much are they raising?", { ph: "$1.5M" })}${f("room_left", "Room left for the hunt (optional)", { ph: "$200K, or full", max: 80, hint: "How much of the round is still open to members. Update it as it fills." })}</div>
        <div class="grid3">${f("valuation_cap", "Valuation cap", { ph: "$12M post" })}${f("discount", "Discount", { ph: "20%" })}<div><label for="f-min_tier">Smallest check they take ($)</label><input id="f-min_tier" name="min_tier" required inputmode="decimal" maxlength="20" placeholder="25,000" value="${money(d.min_tier)}"><div class="hint">Members of the deal's hunt see it if their check size is this or more.</div></div></div>
        <div class="grid2">${f("deadline", "When does it close?", { ph: "Nov 30, or rolling", max: 40 })}${hunts.length
          ? `<div><label>Which hunt sees it?</label><div class="huntpick">${hunts.map((h) => `<label><input type="radio" name="home_hunt" value="${h.id}" required ><span>${esc(h.name)}</span></label>`).join("")}</div><div class="hint">Members outside this hunt don't see the deal.</div></div>`
          : "<div></div>"}</div>
        ${!id && !hunts.length ? `<div class="whosees"><label>Who sees it?</label>
          <div class="hint" style="margin:0 0 8px">Name a hunt and add the emails of the people you want to see it. It's saved as a new hunt you lead, and each person gets an invite. The deal shows to each person once they join. Nobody else sees it.</div>
          <div style="max-width:360px"><label for="f-newhunt">Name the hunt</label><input id="f-newhunt" name="new_hunt" required maxlength="60" placeholder="The Tuesday table"></div>
          <div style="margin-top:10px;max-width:520px"><label for="f-invites">Their emails (optional)</label><textarea id="f-invites" name="invite_emails" maxlength="2000" placeholder="ana@example.com, sam@example.com"></textarea><div class="hint">Separate with commas or new lines. You can also invite people later from the hunt's page.</div></div></div>` : ""}
        ${f("invest_url", "Where members invest (optional)", { ph: "https://… the company's SAFE signing page, Wefunder page or wire instructions", max: 300, hint: "The founder's own link. Members invest straight with the company; Stag Hunt never holds or moves money. Share it only if the founder is happy for the hunt to have it." })}
        <label class="check"><input type="checkbox" name="accredited_only" ${d.accredited_only ? "checked" : ""}>Only open to accredited investors</label>
        <label class="check"><input type="checkbox" name="round_public" ${d.round_public ? "checked" : ""}>This round is already public (fine to mention outside the hunt)</label>
      </div></div>
      <div class="panel"><div class="ph"><h3>Deck and materials</h3><span class="small muted">Optional · links only</span></div><div class="pb">
        <p class="small" style="margin-top:-2px">Paste links the founder shared: a DocSend, Google Drive or Pitch deck, a demo video, a data room. Only share what the founder is OK with the hunt seeing. Your own notes and research are yours to share or keep.</p>
        <div id="mats"></div>
        <button class="link small" type="button" id="addmat" style="margin-top:12px">+ Add a link</button>
      </div></div>
      <div class="panel"><div class="ph"><h3>Why should we care?</h3></div><div class="pb">
        ${f("how_found", "How do you know the people behind it?", { area: true, req: true, ph: "e.g. she was my lab partner for two years, and I've watched her ship…", hint: "Early investors back the team. Your name stands behind them, and members who want to meet them will ask you for the intro." })}
        ${f("why_now", "Why now?", { req: true, max: 600, ph: "One line on why the timing is right" })}
        ${f("disclosure", "Any connection to the company?", { area: true, max: 600, ph: "None, or e.g. I'm friends with the founder / I advise them", hint: "If you work there, advise them, or already invested, just say so." })}
      </div></div>
      ${id ? `<div class="panel"><div class="ph"><h3>Status</h3></div><div class="pb"><select name="status">${Object.entries(STATUS).map(([k, l]) => `<option value="${k}" ${d.status === k ? "selected" : ""}>${l}</option>`).join("")}</select></div></div>`
           : `<div class="panel" id="score"><div class="ph"><h3>Your call</h3><span class="small muted">Your own, before anyone else's</span></div><div class="pb">${scorecardHtml(true)}</div></div>`}
      ${id ? "" : `<div class="panel"><div class="ph"><h3>Our standard</h3></div><div class="pb">
        <p class="small" style="margin-top:-2px">Members look for deals they'd be proud to back. No gambling, adult content, or cheating or deceiving people.</p>
        <label class="check"><input type="checkbox" name="meets_standard" required>This company doesn't make money from gambling, adult content, or cheating or deceiving people.</label>
        <label class="check"><input type="checkbox" name="investing" required>I am investing my own money in this round, or I have already.</label>
        <p class="small muted" style="margin:8px 0 0">Members share only deals they invest in themselves. When you share, the company, website, round, terms and smallest check are sealed with today's date, along with this statement.</p>
      </div></div>`}
      ${id ? `<p class="small muted" style="margin:0">The company, website, round, terms and smallest check were sealed when the deal was shared. You can fix a mistake, and every change shows on the deal with its date.</p>` : ""}
      <div class="row"><button class="btn" type="submit">${id ? "Save changes" : "Share with the hunt"}</button><a class="btn ghost" href="${id ? "#/deals/" + id : "#/deals"}">Cancel</a></div>
      <div class="msg err"></div>
    </form>`;
  const form = $("#dealform");
  const LABELS = ["Founder video", "Pitch deck", "Demo", "Data room", "Founder's link", "Memo", "My notes", "Other"];
  const matRow = (m = {}) => {
    const row = document.createElement("div");
    row.className = "matrow";
    row.innerHTML = `<select aria-label="Link type">${LABELS.map((l) => `<option ${m.label === l ? "selected" : ""}>${l}</option>`).join("")}</select>
      <input type="url" inputmode="url" placeholder="https://docsend.com/view/…" value="${esc(m.url || "")}" aria-label="Link">
      <button type="button" class="link small" aria-label="Remove link">Remove</button>`;
    row.querySelector("button").onclick = () => row.remove();
    $("#mats").appendChild(row);
  };
  let existingMats = []; try { existingMats = JSON.parse(d.materials || "[]"); } catch {}
  (existingMats.length ? existingMats : [{ label: "Pitch deck" }]).forEach(matRow);
  $("#addmat").onclick = () => { if ($$("#mats .matrow").length < 6) matRow({ label: "Other" }); };
  const readMats = () => $$("#mats .matrow").map((r) => ({ label: r.querySelector("select").value, url: r.querySelector("input").value.trim() })).filter((m) => m.url);
  if (!id) wireScorecard(form);
  // Startup-only parts hide, and stop being required, when the deal isn't a startup round.
  const suParts = [...$$("#dealform .panel.su"), ...["stage", "valuation_cap", "discount"].map((k) => form.elements[k]?.closest("div")).filter(Boolean)];
  const syncType = () => {
    const su = STARTUP_ROUNDS.includes(form.elements.round_type.value);
    for (const el of suParts) {
      el.hidden = !su;
      for (const inp of el.querySelectorAll("input,select,textarea")) {
        if (inp.required) inp.dataset.req = "1";
        inp.required = su && inp.dataset.req === "1";
      }
    }
  };
  form.elements.round_type.addEventListener("change", syncType);
  syncType();
  const fillBtn = $("#fill-rec");
  if (fillBtn) fillBtn.onclick = async () => {
    fillBtn.disabled = true; fillBtn.textContent = "Filling in…";
    const note = fillBtn.nextElementSibling;
    try {
      const { fields } = await api(`/api/rec/${rd.rec_id}/fill`, {});
      let n = 0;
      for (const [k, val] of Object.entries(fields)) {
        const el = form.elements[k];
        if (!el || el.tagName === "SELECT" || el.value.trim()) continue;
        el.value = val; el.classList.add("ai-filled"); n++;
        el.addEventListener("input", () => el.classList.remove("ai-filled"), { once: true });
      }
      rd.draft = { ...rd.draft, ...fields }; sessionStorage.setItem("recDraft", JSON.stringify(rd));
      fillBtn.remove();
      note.innerHTML = n ? `Filled ${n} more box${n > 1 ? "es" : ""}, shaded below. Check each one. Anything still empty wasn't said on the call. Then make <a href="#score">your call</a>.`
                         : "Nothing else came up on the call. Fill in what's left, then make your call.";
    } catch (e) { fillBtn.disabled = false; fillBtn.textContent = `Fill in the rest from the ${rd.link ? "pitch" : "call"}`; note.textContent = e.message; }
  };
  const discard = $("#discard-rec");
  if (discard) discard.onclick = async () => {
    if (!(await ask("Discard this draft and delete the transcript?"))) return;
    try { await api(`/api/rec/${rd.rec_id}/delete`, {}); } catch {}
    sessionStorage.removeItem("recDraft"); router();
  };
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    submitting(form, async () => {
      const o = formData(form);
      o.materials = readMats();
      if (!id && !hunts.length) {   // make the hunt once, even if the deal itself needs a second try
        const emails = [...new Set(String(o.invite_emails || "").split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean))];
        const badEmail = emails.find((x) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
        if (badEmail) throw new Error(`"${badEmail}" doesn't look like an email.`);
        if (!form._hunt) {
          form._hunt = (await api("/api/hunts", { name: o.new_hunt })).id;
          for (const email of emails) { try { await api(`/api/hunts/${form._hunt}/invite`, { email }); } catch {} }
        }
        o.home_hunt = form._hunt; delete o.new_hunt; delete o.invite_emails;
      }
      if (o.materials.some((m) => !/^https:\/\//i.test(m.url) && !/^[\w.-]+\.[a-z]{2,}/i.test(m.url))) throw new Error("One of the links doesn't look right. Paste the full link, starting with https://");
      if (id) { await api("/api/deals/" + id, o); location.hash = "#/deals/" + id; }
      else { const r = await api("/api/deals", { ...o, score: scoreFromForm(o), rec_id: rd ? rd.rec_id : undefined, app_id: app ? app.id : undefined }); sessionStorage.removeItem("recDraft"); location.hash = "#/deals/" + r.id; if (r.held) toast("Shared. Since your account is new, members aren't emailed and the invest link is left off until your 30 days are up."); }
    });
  });
  if (!id) wireTour("share", renderSeq);
}

// Inbound (founder applications)

// Applications grouped by sector, with search.
// Same sector list as SECTORS in src/index.js. Older applications have free-text sectors; keywords place them.
const INBOUND_SECTORS = ["AI and software", "Fintech", "Health and bio", "Climate and energy", "Hardware and robotics",
  "Defense and security", "Consumer", "Commerce and marketplaces", "Education", "Industrial and logistics",
  "Real estate", "Media and gaming", "Other"];
const SECTOR_WORDS = [["AI and software", /\b(ai|a\.i\.|software|saas|dev ?tools?|developer|data|cloud|ml|llm|security software)\b/i],
  ["Fintech", /fin ?tech|payments?|bank|lending|insur|crypto|finance/i], ["Health and bio", /health|bio|medic|pharma|clinic|care\b|therap/i],
  ["Climate and energy", /climate|energy|solar|battery|grid|nuclear|fusion|carbon|storage/i], ["Hardware and robotics", /hardware|robot|device|space|drone/i],
  ["Defense and security", /defen[cs]e|military|security|cyber/i], ["Consumer", /consumer|d2c|dtc|social|food|beverage|apparel|fitness/i],
  ["Commerce and marketplaces", /commerce|marketplace|retail|shop/i], ["Education", /educat|edtech|learning|school/i],
  ["Industrial and logistics", /industr|logistic|manufactur|supply|freight|construction|agri/i], ["Real estate", /real estate|proptech|housing|property/i],
  ["Media and gaming", /media|gaming|game|music|content|creator/i]];
const sectorFolder = (t) => { t = String(t || "").trim(); if (INBOUND_SECTORS.includes(t)) return t;
  const hit = SECTOR_WORDS.find(([, re]) => re.test(t)); return hit ? hit[0] : "Other"; };
const IB_STAGES = { idea: "Idea", pre_seed: "Pre-seed", seed: "Seed", series_a: "Series A", later: "Later" };
const IB_REGIONS = { us_northeast: "US Northeast", us_west: "US West", us_south: "US South", us_midwest: "US Midwest", canada: "Canada",
  latam: "Latin America", europe: "Europe", africa: "Africa", asia: "Asia", oceania: "Oceania" };
const IB_REVENUE = { none: "No revenue yet", under_10k: "Under $10K a month", "10k_100k": "$10K to $100K a month", over_100k: "Over $100K a month" };
function inboundCard(a) {
  const hay = [a.company, a.one_liner, a.sector, a.founder_name, a.round_type, a.school].join(" ").toLowerCase();
  const facts = [IB_STAGES[a.stage], IB_REGIONS[a.region], IB_REVENUE[a.revenue], a.technical ? "Technical founder" : "", a.repeat_founder ? "Started a company before" : "",
    a.years_in_field != null ? a.years_in_field + (a.years_in_field === 1 ? " year" : " years") + " in the field" : "", a.school].filter(Boolean);
  return `<a href="#/inbound/${a.id}" class="ib-card" data-q="${esc(hay)}" data-stage="${esc(a.stage || "")}" data-region="${esc(a.region || "")}" data-revenue="${esc(a.revenue || "")}"
    data-round="${esc(a.round_type || "")}" data-tech="${a.technical ? 1 : 0}" data-repeat="${a.repeat_founder ? 1 : 0}" data-years="${a.years_in_field ?? ""}"
    data-deck="${a.deck_url ? 1 : 0}" data-aloud="${a.interview_id || a.pitched_aloud ? 1 : 0}" data-open="${a.status === "claimed" ? 0 : 1}"><span class="grow"><b>${esc(a.company)}</b> <span class="small muted">${esc(a.one_liner)}</span>
    <span class="small faint" style="display:block;margin-top:2px">${esc(a.founder_name)} · ${esc(a.round_type)}${a.raise_amount ? " · Raising " + esc(a.raise_amount) : ""} · ${ago(a.created_at)}</span>
    ${a.to_me ? '<span class="ib-facts"><span><b>Sent to you</b></span></span>' : ""}${facts.length ? `<span class="ib-facts">${facts.map((f) => `<span>${esc(f)}</span>`).join("")}</span>` : ""}</span>
    ${a.status === "claimed" ? `<span class="pill">${a.claimed_by === state.me.id ? "Your call" : esc(firstName(a.claimer_name)) + " is on it"}</span>` : '<span class="small">Open →</span>'}</a>`;
}
const ibSelect = (id, label, opts) => `<label class="ib-sel"><span>${label}</span><select id="${id}"><option value="">Any</option>${Object.entries(opts).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("")}</select></label>`;
const ibToggle = (key, label) => `<button type="button" class="ib-tog" data-key="${key}" aria-pressed="false">${label}</button>`;
function inboundBody(apps) {
  if (!apps.length) return `<div class="panel">${emptyState("No applications waiting", "Founders apply at staghunts.com/apply. Send the link to anyone worth hearing from.")}</div>`;
  const by = {}; apps.filter((a) => !a.to_me).forEach((a) => (by[sectorFolder(a.sector)] ||= []).push(a));
  const folders = INBOUND_SECTORS.filter((k) => by[k]);
  // Founders who applied through your firm link and asked to send it to you, first.
  const toMe = apps.filter((a) => a.to_me);
  const sent = toMe.length ? `<div class="panel" style="margin-bottom:16px"><div class="ph"><h3>Sent to you</h3><span class="small muted">Through your firm link</span></div><div class="list">${toMe.map(inboundCard).join("")}</div></div>` : "";
  return `${sent}<div class="ib-search"><input id="ib-q" type="search" placeholder="Search companies, what they do, a space or a university" aria-label="Search applications" autocomplete="off"></div>
    <div class="ib-filters">
      <div class="ib-sels">${ibSelect("ib-stage", "Stage", IB_STAGES)}${ibSelect("ib-region", "Location", IB_REGIONS)}${ibSelect("ib-revenue", "Revenue", IB_REVENUE)}
        ${ibSelect("ib-round", "Raising with", { SAFE: "SAFE", "Convertible note": "Convertible note", "Priced round": "Priced round", Other: "Other" })}
        ${ibSelect("ib-years", "Years in the field", { 2: "2 or more", 5: "5 or more", 10: "10 or more" })}</div>
      <div class="ib-togs">${ibToggle("tech", "Technical founder")}${ibToggle("repeat", "Started a company before")}${ibToggle("deck", "Has a deck")}${ibToggle("aloud", "Pitched out loud")}${ibToggle("open", "Nobody on it yet")}</div>
    </div>
    <div class="ib-folders">${folders.map((k) => `<details class="ib-folder panel" data-sector="${esc(k)}"><summary><span class="ib-name">${esc(k)}</span><span class="ib-n">${by[k].length}</span></summary><div class="list">${by[k].map(inboundCard).join("")}</div></details>`).join("")}</div>
    <p class="muted ib-none" hidden>Nothing matches. Try fewer filters.</p>`;
}
function wireInbound() {
  const q = $("#ib-q"); if (!q) return;
  const val = (id) => $("#" + id).value;
  const run = () => {
    const v = q.value.trim().toLowerCase(), st = val("ib-stage"), rg = val("ib-region"), rv = val("ib-revenue"), rd = val("ib-round"), yr = +val("ib-years") || 0;
    const on = [...document.querySelectorAll(".ib-tog[aria-pressed=true]")].map((b) => b.dataset.key);
    const filtering = !!(v || st || rg || rv || rd || yr || on.length); let any = false;
    document.querySelectorAll(".ib-folder").forEach((f) => { let n = 0;
      f.querySelectorAll(".ib-card").forEach((c) => { const d = c.dataset;
        const ok = (!v || d.q.includes(v) || f.dataset.sector.toLowerCase().includes(v)) && (!st || d.stage === st) && (!rg || d.region === rg) && (!rv || d.revenue === rv)
          && (!rd || d.round === rd) && (!yr || (d.years !== "" && +d.years >= yr)) && on.every((k) => d[k] === "1");
        c.hidden = !ok; if (ok) n++; });
      f.hidden = !n; if (filtering) f.open = n > 0; f.querySelector(".ib-n").textContent = n; if (n) any = true; });
    document.querySelector(".ib-none").hidden = any;
  };
  q.oninput = run;
  document.querySelectorAll(".ib-filters select").forEach((s) => (s.onchange = run));
  document.querySelectorAll(".ib-tog").forEach((b) => (b.onclick = () => { b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") === "true" ? "false" : "true"); run(); }));
}
async function viewInbound(_, seq) {
  if (!dealsOpen() && state.me.role !== "admin") {
    $("#view").innerHTML = `<div class="pagehead"><div><h1>Founder applications</h1></div></div><div class="panel">${emptyState("Applications will show here", state.me.accredited === "none" ? "Founders' applications are for accredited investors." : `They open for you on ${dealsOpenOn()}, with deals.`)}</div>`;
    return;
  }
  const cal = query().get("calendar");
  if (cal) { toast(cal === "connected" ? "Google Calendar connected" : "Couldn't connect Google Calendar. Try again."); history.replaceState(null, "", "#/inbound"); }
  const { applications: apps, needs_share } = await api("/api/inbound");
  if (seq !== renderSeq) return;
  if (needs_share) {
    $("#view").innerHTML = `<div class="pagehead"><div><h1>Founder applications</h1></div></div><div class="panel">${emptyState("Applications will show here", "They open for you once you share your first deal.", '<a class="btn sm ghost" href="#/deals/new">Share a deal</a>')}</div>`;
    return;
  }
  $("#view").innerHTML = `
    <div class="pagehead"><div><h1>Founder applications</h1></div><div class="row">${apps.length ? tourBtn("inbound") : ""}<button class="btn ghost" type="button" id="copyapply">Copy the apply link</button></div></div>
    <p class="muted" style="max-width:640px;margin-top:-6px">Founders who applied. If one fits, take the call, then share it as your deal.</p>
    ${inboundBody(apps)}`;
  wireInbound();
  wireTour("inbound", seq);
  $("#copyapply").onclick = async () => { try { await navigator.clipboard.writeText("https://staghunts.com/apply/"); toast("Apply link copied"); } catch { toast("staghunts.com/apply"); } };
  live(() => router(), (ev) => ev.what === "inbound");
}

async function viewApplication(id) {
  const { application: a, mine, calendar_ready } = await api("/api/inbound/" + id);
  if (a.status === "posted" && a.deal_id) { location.replace("#/deals/" + a.deal_id); return; }
  const first = firstName(a.founder_name);
  const fact = (l, val) => (val ? `<div><dt>${l}</dt><dd>${esc(val)}</dd></div>` : "");
  const qa = (l, val) => (val ? `<div><div class="q">${l}</div><div class="prose">${linkify(val)}</div></div>` : "");
  const observer = state.me.role === "observer";
  const sentNote = a.to_me && !mine && a.founder_email ? `<div class="notice"><b>${esc(first)} sent this to you</b> through your firm link. You can write to them directly at <a href="mailto:${esc(a.founder_email)}">${esc(a.founder_email)}</a>.</div>` : "";
  const action = sentNote + (a.status === "open"
    ? (observer ? "" : `<div class="notice"><p style="margin:0 0 10px"><b>Want to take the call?</b> You'll get ${esc(first)}'s email. After you talk, share it as your deal. Others see that you're on it.</p><button class="btn sm" id="claim">I'll take the call</button></div>`)
    : mine
      ? `<div class="notice"><p style="margin:0 0 10px"><b>You're taking this call.</b> Reach ${esc(first)} at <a href="mailto:${esc(a.founder_email)}">${esc(a.founder_email)}</a>. When you've talked, share it as your deal.</p>
          ${callBox(a, first, calendar_ready)}
          <div class="row"><a class="btn sm" href="#/deals/new?from=${a.id}">Share as my deal</a><a class="btn ghost sm" href="mailto:${esc(a.founder_email)}?subject=${encodeURIComponent(a.company + " and Stag Hunt")}">Email ${esc(first)}</a><button class="link small" id="release">Let someone else take it</button></div></div>`
      : `<div class="notice"><b>${esc(a.claimer_name)}</b> is taking this call. If they share it, it shows up in Deals for members to say yes or no.${state.me.role === "admin" ? ' <button class="link small" id="release">Reopen it</button>' : ""}</div>`);
  $("#view").innerHTML = `
    <div class="dealhead"><div><div class="row"><a href="#/inbound" class="small">← Applications</a><span class="pill">Founder applied</span>${a.season ? `<span class="pill">${esc(moonName(a.season))}</span>` : ""}${a.prev_season ? `<span class="pill">Applied before: ${esc(moonName(a.prev_season))}</span>` : ""}${a.to_me ? '<span class="pill">Sent to you</span>' : ""}${a.interview || a.pitched_aloud ? '<span class="pill">Pitched out loud</span>' : ""}${a.accredited_only ? '<span class="pill">Accredited only</span>' : ""}${a.sector ? `<span class="pill">${esc(a.sector)}</span>` : ""}${[IB_STAGES[a.stage], IB_REGIONS[a.region], IB_REVENUE[a.revenue], a.technical ? "Technical founder" : "", a.repeat_founder ? "Started a company before" : "", a.years_in_field != null ? a.years_in_field + " years in the field" : "", a.school].filter(Boolean).map((t) => `<span class="pill">${esc(t)}</span>`).join("")}</div>
      <h1>${esc(a.company)}</h1><div class="one">${esc(a.one_liner)}</div>
      <div class="small faint" style="margin-top:8px">${esc(a.founder_name)}${(a.cofounders || []).length ? ` with ${esc(a.cofounders.join(", "))}` : ""} applied ${ago(a.created_at)}${a.website ? ` · <a href="${esc(a.website)}" target="_blank" rel="noopener noreferrer">${esc(bareUrl(a.website))}</a>` : ""}${a.founder_link ? ` · <a href="${esc(a.founder_link)}" target="_blank" rel="noopener noreferrer">${esc(first)}'s profile</a>` : ""}</div></div></div>
    ${action}
    <dl class="facts">${fact("Round", a.round_type)}${fact("Raising", a.raise_amount)}${fact(STARTUP_ROUNDS.includes(a.round_type) ? "Valuation cap" : "Key terms", a.valuation_cap)}${fact("Smallest check", a.min_check)}${fact("Closes", a.deadline)}</dl>
    ${(() => { const m = [["Founder video", a.video_url], ["Pitch deck", a.deck_url]].filter(([, u]) => u);
      return m.length ? `<div class="mats">${m.map(([l, u]) => `<a class="mat" href="${esc(u)}" target="_blank" rel="noopener noreferrer"><span class="ml">${l}</span><span class="mu">${esc(bareUrl(u).slice(0, 48))}</span><span class="mx">↗</span></a>`).join("")}</div>` : ""; })()}
    <div class="stack-lg" style="max-width:760px">
      ${a.what_changed || (a.notes && a.notes.length) ? `<div class="panel"><div class="ph"><h3>Progress</h3><span class="small muted">In the founder's words</span></div><div class="pb qa">
        ${a.what_changed ? qa("Since " + esc(a.prev_season ? "the " + moonName(a.prev_season) : "last time"), a.what_changed) : ""}${(a.notes || []).map((n) => { const d = esc(new Date(n.created_at * 1000).toLocaleDateString(undefined, { month: "long", day: "numeric" }));
          return n.fields ? `<div><div class="q">${d} · Monthly update</div></div>` + [["better", "What got better"], ["numbers", "The numbers"], ["need", "What would help"]].map(([k, l]) => qa(l, n.fields[k])).join("") : qa(d, n.body); }).join("")}</div></div>` : ""}
      ${a.interview ? `<div class="panel"><div class="ph"><h3>The interview</h3><span class="small muted">${Math.max(1, Math.round((a.interview.duration_secs || 0) / 60))} min with the AI interviewer</span></div><div class="pb">
        <audio controls preload="none" src="/api/inbound/${a.id}/interview" style="width:100%"></audio>
        <details style="margin-top:12px"><summary class="small">Read the transcript</summary><div class="prose small" style="margin-top:10px;white-space:pre-wrap">${esc(a.interview.transcript || "")}</div></details>
        <p class="small faint" style="margin:10px 0 0">The answers on this page were drafted from this conversation and checked by the founder. The AI never judged the company.</p></div></div>` : ""}
      ${a.customers || a.traction || a.acquisition || a.competition ? `<div class="panel"><div class="ph"><h3>Where it is today</h3><span class="small muted">In the founder's words</span></div><div class="pb qa">
        ${qa("Who pays", a.customers)}${qa("The numbers so far", a.traction)}${qa("How they get customers", a.acquisition)}${qa("Competition", a.competition)}</div></div>` : ""}
      ${a.specific_knowledge || a.team ? `<div class="panel"><div class="ph"><h3>The founders</h3><span class="small muted">In the founder's words</span></div><div class="pb qa">
        ${qa("What they know that most people don't", a.specific_knowledge)}${qa("The team", a.team)}</div></div>` : ""}
      <div class="panel"><div class="ph"><h3>Where it's going</h3><span class="small muted">In the founder's words</span></div><div class="pb qa">
        ${qa("In ten years", a.vision)}${qa("If they win, they own", a.end_state)}${qa("How growth builds", a.flywheel)}${qa("Next goal", a.next_goal)}${qa("After that", a.milestones)}${qa("Blocking it", a.blocker)}${qa("Biggest risk, in their words", a.biggest_risk)}</div></div>
      ${a.burn || a.raised_so_far || a.round_buys || a.price_reason || a.committed ? `<div class="panel"><div class="ph"><h3>The round</h3><span class="small muted">In the founder's words</span></div><div class="pb qa">
        ${qa("Monthly burn", a.burn)}${qa("Raised before", a.raised_so_far)}${qa("This round gets them to", a.round_buys)}${qa("Why this price", a.price_reason)}${qa("Committed so far", a.committed)}</div></div>` : ""}
      <div class="panel"><div class="pb qa">${qa("Why " + esc(first), a.why_you)}${qa("Why now", a.why_now)}${qa("Heard about us from", a.heard_from)}</div></div>
      ${state.me.role === "admin" ? '<div><button class="btn danger sm" id="remove">Remove application</button></div>' : ""}
    </div>`;
  const act = (sel, path, after) => { const b = $(sel); if (b) b.onclick = async () => { b.disabled = true; try { await api(path, {}); after(); } catch (e) { toast(e.message); b.disabled = false; } }; };
  act("#claim", `/api/inbound/${id}/claim`, () => router());
  act("#release", `/api/inbound/${id}/release`, () => router());
  wireCallBox(a, id);
  const rm = $("#remove");
  if (rm) rm.onclick = async () => { if (!(await ask("Remove this application? Use this for spam or companies that break our standard."))) return; await api(`/api/admin/inbound/${id}/delete`, {}); location.hash = "#/inbound"; };
  live(() => router(), (ev) => ev.what === "inbound" && (!ev.id || ev.id === id));
}

// Founder calls
// The member who took the call offers a few times; the founder picks one on a private link, and
// Stag Hunt's Google calendar invites both with a Meet link. Times show in this browser's time zone.
const callTime = (s) => new Date(s * 1000).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" });
function callBox(a, first, ready) {
  if (!ready) return state.me.role === "admin"
    ? `<div class="callbox"><p class="small" style="margin:0 0 8px">Calls can be booked with a Google Meet link once a Google account is connected for the "Stag Hunt calls" calendar.</p><button class="btn ghost sm" type="button" id="gcal">Connect Google Calendar</button></div>` : "";
  const c = a.call, form = (lead) => `<form class="callbox" id="callform" novalidate>
      ${lead ? `<p class="small" style="margin:0 0 8px">${lead}</p>` : ""}
      <p class="small" style="margin:0 0 8px"><b>Offer ${esc(first)} a few times</b> (your time zone). ${esc(first)} picks one, and Google Calendar invites you both with a Meet link. ${esc(first)} sees your name and email on the invite.</p>
      ${slotPicker()}
      <div class="row" style="margin-top:10px">
        <label class="small">Length <select id="callmin">${[15, 30, 45].map((m) => `<option value="${m}"${m === 30 ? " selected" : ""}>${m} min</option>`).join("")}</select></label></div>
      <div class="row" style="margin-top:10px"><button class="btn sm" type="submit">Send times to ${esc(first)}</button></div></form>`;
  if (!c || c.status === "canceled") return form("");
  if (c.status === "booked") return `<div class="callbox"><p style="margin:0 0 8px"><b>Call booked:</b> ${esc(callTime(c.starts_at))}, ${c.minutes} min.</p>
      <div class="row">${c.meet_url ? `<a class="btn sm" href="${esc(c.meet_url)}" target="_blank" rel="noopener noreferrer">Join Google Meet</a>` : ""}<button class="link small" type="button" id="callcancel">Cancel the call</button></div></div>`;
  if (c.status === "offered" || c.status === "booking") return `<div class="callbox"><p style="margin:0 0 6px"><b>Times sent ${esc(ago(c.sent_at))}.</b> Waiting for ${esc(first)} to pick one.</p>
      <ul class="small" style="margin:0 0 8px">${c.slots.map((s) => `<li>${esc(callTime(s))}</li>`).join("")}</ul>
      <div class="row"><button class="link small" type="button" id="callnew">Send new times</button><button class="link small" type="button" id="callcancel">Withdraw the times</button></div><div id="callnewbox" hidden>${form("")}</div></div>`;
  if (c.status === "other_times") return form(`<b>${esc(first)} asked for other times.</b>${c.founder_note ? ` &ldquo;${esc(c.founder_note)}&rdquo;` : ""}`);
  if (c.status === "expired") return form(`None of your times were picked, and they've passed.`);
  if (c.status === "held") return `<div class="callbox"><p class="small" style="margin:0">You had the call on ${esc(callTime(c.starts_at))}.</p></div>`;
  return form("");
}
// A simple picker: a row of days, then the times that day, then the times picked so far (up to 5).
const PICK_DAYS = 14, PICK_FROM = 8, PICK_TO = 20;   // 8am to 8pm, every 30 minutes
function slotPicker() {
  const days = [...Array(PICK_DAYS)].map((_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i); return d; });
  const dayBtn = (d, i) => `<button type="button" class="pk-day${i === 0 ? " on" : ""}" data-day="${d.getTime()}"><span>${i === 0 ? "Today" : i === 1 ? "Tomorrow" : esc(d.toLocaleDateString(undefined, { weekday: "short" }))}</span><b>${esc(d.toLocaleDateString(undefined, { month: "short", day: "numeric" }))}</b></button>`;
  return `<div class="picker"><div class="pk-days" role="group" aria-label="Day">${days.map(dayBtn).join("")}</div>
    <div class="pk-times" id="pktimes" role="group" aria-label="Time"></div>
    <div class="pk-picked" id="pkpicked"><span class="small muted">Pick up to 5 times.</span></div></div>`;
}
function wirePicker(form) {
  const picked = [];
  let day = Number(form.querySelector(".pk-day.on").dataset.day);
  const lbl = (s) => new Date(s * 1000).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const times = () => {
    const soon = Date.now() / 1000 + 3600, out = [];
    for (let m = PICK_FROM * 60; m < PICK_TO * 60; m += 30) { const d = new Date(day); d.setHours(Math.floor(m / 60), m % 60, 0, 0); out.push(Math.floor(d.getTime() / 1000)); }
    form.querySelector("#pktimes").innerHTML = out.map((t) => `<button type="button" class="pk-time${picked.includes(t) ? " on" : ""}" data-t="${t}"${t < soon ? " disabled" : ""}>${esc(new Date(t * 1000).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }))}</button>`).join("");
  };
  const list = () => {
    form.querySelector("#pkpicked").innerHTML = picked.length
      ? picked.sort((a, b) => a - b).map((t) => `<span class="pk-chip">${esc(lbl(t))}<button type="button" aria-label="Remove" data-rm="${t}">&times;</button></span>`).join("")
      : '<span class="small muted">Pick up to 5 times.</span>';
  };
  form.querySelector(".pk-days").onclick = (e) => { const b = e.target.closest(".pk-day"); if (!b) return; form.querySelectorAll(".pk-day").forEach((x) => x.classList.toggle("on", x === b)); day = Number(b.dataset.day); times(); };
  form.querySelector("#pktimes").onclick = (e) => {
    const b = e.target.closest(".pk-time"); if (!b || b.disabled) return;
    const t = Number(b.dataset.t), i = picked.indexOf(t);
    if (i >= 0) picked.splice(i, 1); else if (picked.length < 5) picked.push(t); else return toast("Up to 5 times.");
    times(); list();
  };
  form.querySelector("#pkpicked").onclick = (e) => { const b = e.target.closest("[data-rm]"); if (!b) return; picked.splice(picked.indexOf(Number(b.dataset.rm)), 1); times(); list(); };
  times();
  return () => picked.slice();
}

function wireCallBox(a, id) {
  const g = $("#gcal");
  if (g) g.onclick = async () => { g.disabled = true; try { const r = await api("/api/admin/calendar/connect"); location.href = r.url; } catch (e) { toast(e.message); g.disabled = false; } };
  const nw = $("#callnew"); if (nw) nw.onclick = () => { const b = $("#callnewbox"); b.hidden = !b.hidden; };
  const cx = $("#callcancel");
  if (cx) cx.onclick = async () => {
    if (!(await ask(a.call && a.call.status === "booked" ? "Cancel this call? Google Calendar tells both of you." : "Withdraw these times? The founder's link stops working."))) return;
    cx.disabled = true; try { await api(`/api/inbound/${id}/call/cancel`, {}); router(); } catch (e) { toast(e.message); cx.disabled = false; } };
  const f = $("#callform");
  const getPicked = f ? wirePicker(f) : null;
  if (f) f.onsubmit = async (e) => {
    e.preventDefault();
    const slots = getPicked();
    if (!slots.length) return toast("Pick at least one time.");
    const btn = f.querySelector("button[type=submit]"); btn.disabled = true;
    try {
      const r = await api(`/api/inbound/${id}/call`, { slots, minutes: Number($("#callmin").value), tz: Intl.DateTimeFormat().resolvedOptions().timeZone });
      toast(r.emailed === false ? "Saved, but the email didn't go out. Try again." : "Times sent"); router();
    } catch (err) { toast(err.message); btn.disabled = false; }
  };
}

// Deal page
// What the sharer stated when they shared the deal, and every later change to a sealed fact.
function trustLine(t, first) {
  const said = t.sealed_at ? `Sealed ${date(t.sealed_at)}. ${first} said they invest their own money in this round${t.sharer_logged ? ", and has logged an investment" : ""}.` : "";
  const edits = (t.edits || []).map((e) => `<li>${esc(e.label)}: ${esc(e.before ?? "empty")} to ${esc(e.after ?? "empty")}, by ${esc(e.name)}, ${date(e.at)}</li>`).join("");
  if (!said && !edits) return "";
  return `<div class="small muted" style="margin-top:6px">${said}${edits ? ` <details class="sealed-edits"><summary>Changed after sharing (${t.edits.length})</summary><ul>${edits}</ul></details>` : ""}</div>`;
}

// Contact the sharer, double opt-in: no email address is shared unless the sharer accepts.
function meetPanel(intros, brought, first) {
  const head = `<div class="ph"><h3>Meet the team</h3>${intros.count ? `<span class="small muted">${intros.count} asked</span>` : ""}</div>`;
  const STATE = { accepted: "Accepted", declined: "You said not now", emailed: "Emailed to you" };
  let body;
  if (brought) {
    body = intros.who.length ? `<div class="who">${intros.who.map((w) => `<div class="w">
        <div class="row between"><b>${esc(w.name)}</b><span class="small faint">${ago(w.at)}</span></div>
        ${w.note ? `<div class="small" style="margin-top:4px">${esc(w.note)}</div>` : ""}
        ${w.status === "waiting" ? `<div class="row" style="margin-top:8px"><button class="btn sm" type="button" data-intro="${esc(w.member_id)}" data-answer="yes" data-name="${esc(firstName(w.name))}">Accept</button><button class="btn ghost sm" type="button" data-intro="${esc(w.member_id)}" data-answer="no">Not now</button></div>`
          : `<div class="small muted" style="margin-top:4px">${STATE[w.status] || ""}</div>`}</div>`).join("")}</div>
        <p class="small muted" style="margin:10px 0 0">If you accept, you each get the other's email address. If you choose Not now, they hear "not now" and nobody's address is shared.</p>`
      : '<p class="small muted" style="margin:0">When members ask to meet the founders, you get an email and the request shows here. You choose whether to connect them.</p>';
  } else if (intros.mine) {
    body = `<p class="small" style="margin:0">${{
      waiting: `You asked ${first} for an introduction. Nobody's email address is shared unless ${first} accepts.`,
      accepted: `${first} accepted. You each have the other's email address now, so check your email.`,
      declined: `${first} can't make this introduction right now. Nobody's email address was shared.`,
      emailed: `You asked ${first} for an introduction. ${first} has your email address and may connect you.`,
    }[intros.my_status] || ""}</p>`;
  } else {
    body = `<p class="small muted" style="margin-top:0">${first} knows the founders and stays the point of contact. ${first} sees your name and note, not your email address. Only if ${first} accepts do you each get the other's.</p>
      <textarea id="intronote" maxlength="300" rows="2" placeholder="A line on why you'd like to meet them (optional)"></textarea>
      <button class="btn ghost block" type="button" id="askintro" style="margin-top:8px">Ask ${first} for an intro</button>`;
  }
  return `<div class="panel">${head}<div class="pb">${body}</div></div>`;
}

// After a yes: did they go on to meet the founders, and did they invest? Kept beside the call, which stays locked.
function afterYesBlock(call, after, inv) {
  const invested = inv ? "You logged an investment." : "Invested? Log it under <b>Who invested</b>.";
  if (call.met) return `<div class="small muted" style="margin-top:12px">${invested}</div>`;
  const pick = (met, label) => `<button class="btn ${after && after.met === (met ? 1 : 0) ? "" : "ghost "}sm" type="button" data-afteryes="${met ? 1 : 0}">${label}</button>`;
  return `<div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--line)">
    <div class="small">You said yes before meeting the founders. Have you met them since?</div>
    <div class="row" style="gap:8px;margin-top:8px">${pick(true, "Yes, we met")}${pick(false, "Not yet")}</div>
    <div class="small muted" style="margin-top:8px">${invested}</div></div>`;
}

async function viewDeal(id, seq) {
  const r = await api("/api/deals/" + id);
  if (seq !== undefined && seq !== renderSeq) return;
  const { deal: d, scores, investments, updates, can_edit, pledges: pl = { locked: [], waiting: 0 }, intros = { count: 0, mine: false, who: [] }, trust = {} } = r;
  const first = esc(firstName(d.poster_name));
  const brought = d.poster_id === state.me.id;
  const mine = scores.find((s) => s.member_id === state.me.id);
  const myInv = investments.find((i) => i.member_id === state.me.id);
  const v = $("#view");
  const fact = (l, val) => (val ? `<div><dt>${l}</dt><dd>${val}</dd></div>` : "");
  const totalRealized = investments.reduce((a, i) => a + (i.realized_cents || 0), 0);
  const totalPaper = investments.reduce((a, i) => a + (i.paper_cents ?? i.amount_cents), 0);

  v.innerHTML = `
    <div class="dealhead">
      <div><div class="row"><a href="#/deals" class="small">← Deals</a>${statusPill(d.status)}${d.accredited_only ? '<span class="pill">Accredited only</span>' : ""}${d.application_id ? '<span class="pill" title="The founder applied through staghunts.com">Founder applied</span>' : ""}${d.sector ? `<span class="pill">${esc(d.sector)}</span>` : ""}${STAGES[d.stage] ? `<span class="pill">${STAGES[d.stage]}</span>` : ""}${REGIONS[d.region] ? `<span class="pill">${REGIONS[d.region]}</span>` : ""}${[REVENUE[d.revenue], d.technical ? "Technical founder" : "", d.repeat_founder ? "Started a company before" : "", d.years_in_field != null ? d.years_in_field + " years in the field" : "", d.school].filter(Boolean).map((t) => `<span class="pill">${esc(t)}</span>`).join("")}</div>
        <h1>${esc(d.company)}</h1><div class="one">${esc(d.one_liner)}</div>
        <div class="small faint" style="margin-top:8px">Shared by <span class="by">${avatar(d.poster_name, d.poster_id, "sm")}<b>${esc(d.poster_name)}</b></span> · ${date(d.created_at)}${d.website ? ` · <a href="${esc(d.website)}" target="_blank" rel="noopener noreferrer">${esc(bareUrl(d.website))}</a>` : ""} · <button class="link small" type="button" id="sharedeal">Share link</button>${brought ? "" : ` · ${reportBtn("deal", d.id, "", d.poster_id, d.poster_name)}`}</div>
        ${trustLine(trust, first)}
        ${d.poster_blocked ? `<div class="small muted" style="margin-top:6px">You blocked ${first}. <a href="#/members/${d.poster_id}">Unblock</a></div>` : ""}</div>
      <div class="bigscore"><div class="n">${tally(d)}</div><div class="small faint">${d.score_count} call${d.score_count === 1 ? "" : "s"}${d.scores_hidden || d.avg_total == null ? "" : ` · ten questions ${fmt1(d.avg_total)}/100`}</div><div style="margin-top:6px">${band(d)}${d.min_tier && state.me.tier && d.min_tier > state.me.tier ? ' <span class="pill" title="The smallest check here is above your check size">Above your check size</span>' : ""}</div>
        ${can_edit ? `<div class="row" style="justify-content:flex-end;margin-top:12px"><select id="status" style="width:auto;padding:6px 8px;font-size:13px">${Object.entries(STATUS).map(([k, l]) => `<option value="${k}" ${d.status === k ? "selected" : ""}>${l}</option>`).join("")}</select>
          <a class="btn ghost sm" href="#/deals/${d.id}/edit">Edit</a>${state.me.role === "admin" ? '<button class="btn danger sm" id="del">Delete</button>' : ""}</div>` : ""}</div>
    </div>

    <dl class="facts">${fact("Hunt", esc(d.hunt_name))}${fact("Round", esc(d.round_type))}${fact("Raising", esc(d.raise_amount))}${fact("Room left", esc(d.room_left))}${fact(STARTUP_ROUNDS.includes(d.round_type) ? "Valuation cap" : "Key terms", esc(d.valuation_cap))}${fact("Discount", esc(d.discount))}${fact("Smallest check", esc(d.min_check))}${fact("Closes", esc(d.deadline))}
      ${fact("Group invested", d.invested_cents ? `${usd(d.invested_cents)} · ${d.investor_count} member${d.investor_count === 1 ? "" : "s"}` : "")}${fact("Round public", d.round_public ? "Yes" : "")}</dl>

    ${(() => { let mats = []; try { mats = JSON.parse(d.materials || "[]"); } catch {}
      return mats.length ? `<div class="mats">${mats.map((m) => `<a class="mat" href="${esc(m.url)}" target="_blank" rel="noopener noreferrer"><span class="ml">${esc(m.label)}</span><span class="mu">${esc(bareUrl(m.url).slice(0, 48))}</span><span class="mx">↗</span></a>`).join("")}</div>` : ""; })()}
    ${investStrip(d)}
    <div class="two">
      <div class="stack-lg">
        <div class="panel vouch"><div class="ph"><h3>How ${first} knows the people behind it</h3></div><div class="pb"><div class="prose">${linkify(d.how_found)}</div></div></div>
        ${d.customers || d.traction || d.acquisition || d.competition ? `<div class="panel"><div class="ph"><h3>Where it is today</h3><span class="small muted">In the founder's words</span></div><div class="pb qa">
          ${[["customers", "Who pays"], ["traction", "The numbers so far"], ["acquisition", "How they get customers"], ["competition", "Competition"]].filter(([k]) => d[k]).map(([k, l]) => `<div><div class="q">${l}</div><div class="prose">${linkify(d[k])}</div></div>`).join("")}</div></div>` : ""}
        ${d.end_state || d.flywheel || d.next_goal || d.blocker ? `<div class="panel"><div class="ph"><h3>Where it's going</h3><span class="small muted">${d.from_recording ? `In the founder's words · drafted by AI from a recorded call, checked by ${esc(firstName(d.poster_name))}` : "In the founder's words"}</span></div><div class="pb qa">
          ${[["end_state", "If they win, they own"], ["flywheel", "How growth builds"], ["next_goal", "Next goal"], ["blocker", "Blocking it"]].filter(([k]) => d[k]).map(([k, l]) => `<div><div class="q">${l}</div><div class="prose">${linkify(d[k])}</div></div>`).join("")}
        </div></div>` : ""}
        <div class="panel"><div class="pb qa">
          <div><div class="q">Why now</div><div class="prose">${linkify(d.why_now)}</div></div>
          <div><div class="q">Disclosed interest</div><div class="prose">${d.disclosure ? linkify(d.disclosure) : '<span class="muted">None disclosed</span>'}</div></div>
        </div></div>
      </div>

      <div class="stack-lg">
        ${mine ? `<div class="panel" id="score"><div class="ph"><h3>Your call</h3>${callPill(mine)}</div><div class="pb who">
          <div class="small muted">Locked when you submitted it, so it stays your own read.</div>${scoreReasons(mine)}${mine.yes ? afterYesBlock(mine, r.after_yes, myInv) : ""}</div></div>`
        : state.me.role === "observer" ? ""
        : brought ? `<div class="panel" id="score"><div class="ph"><h3>Your deal</h3></div><div class="pb"><div class="small muted">You brought it, so you don't make a call. Everyone else's calls stay independent of yours.</div></div></div>`
        : !["reviewing", "founder_call"].includes(d.status) ? `<div class="panel" id="score"><div class="ph"><h3>Calls are closed</h3></div><div class="pb"><div class="small muted">This deal has left review. Calls close then, so every call on the record was made before anyone knew how it turned out.</div></div></div>`
        : `<div class="panel" id="score"><div class="ph"><h3>Would you invest?</h3><a href="#/help" class="small helplink">How calls work</a></div><div class="pb">
          <form id="scoreform">${scorecardHtml()}<button class="btn block" type="submit">Submit my call</button><div class="msg err"></div></form></div></div>`}

        ${d.scores_hidden ? hiddenPanel("Everyone's calls") : ""}<div class="panel" ${d.scores_hidden ? "hidden" : ""}><div class="ph"><h3>Everyone's calls</h3>${scores.length ? `<span class="small muted">${d.yes_count} of ${scores.length} said yes${(() => { const m = scores.filter((s) => s.yes && s.met).length; return d.yes_count ? ` · ${m} of them met the team` : ""; })()}</span>` : ""}</div><div class="pb who">${scores.length ? scores.map((s) => `
          <div class="w"><div class="row between"><span class="row face">${avatar(s.name, s.member_id)}<b>${esc(s.name)}${s.member_id === d.poster_id ? ' <span class="pill">Brought it</span>' : ""}</b></span><span class="row" style="gap:8px">${s.total != null ? `<span class="score">${s.total}<small>/100</small></span>` : ""}${callPill(s)}</span></div>
            ${scoreReasons(s)}${s.member_id !== state.me.id && s.why ? `<div style="text-align:right">${reportBtn("call", s.member_id, d.id, s.member_id, s.name)}</div>` : ""}</div>`).join("") : '<div class="small muted">No calls yet.</div>'}</div></div>

        ${!d.scores_hidden && scores.some(isTen) ? `<div class="panel"><div class="ph"><h3>The ten questions</h3><span class="small muted">Bar: average · outline: lowest to highest</span></div><div class="pb bars">${groupBars(scores)}</div></div>` : ""}

        ${state.me.role === "observer" ? "" : meetPanel(intros, brought, first)}
        ${huntPanel(d, pl, myInv)}
        <div class="panel"><div class="ph"><h3>Who invested</h3></div><div class="pb">
          ${investments.length ? `<div class="who">${investments.map((i) => `<div class="w"><div class="row between"><b>${esc(i.name)}</b><span class="mono">${usd(i.amount_cents)}</span></div>
            <div class="small muted">${i.invested_on ? esc(i.invested_on) + " · " : ""}Cash returned ${usd(i.realized_cents)}${i.paper_cents != null ? ` · Worth today ${usd(i.paper_cents)}` : ""}</div>${i.note ? `<div class="small" style="margin-top:4px">${esc(i.note)}${i.member_id !== state.me.id ? ` · ${reportBtn("investment", i.member_id, d.id, i.member_id, i.name)}` : ""}</div>` : ""}</div>`).join("")}</div>
            <div class="small muted" style="margin-top:10px">Totals: ${usd(d.invested_cents)} in · ${usd(totalRealized)} cash returned · ${usd(totalPaper)} paper value</div>` : '<div class="small muted">No one has logged an investment yet.</div>'}
          <details style="margin-top:14px"><summary class="small" style="cursor:pointer;color:var(--accent)">${myInv ? "Edit my investment" : "I invested"}</summary>
            <form id="invform" style="margin-top:6px">
              <div class="grid2"><div><label>Amount ($)</label><input name="amount_usd" inputmode="decimal" required value="${myInv ? myInv.amount_cents / 100 : ""}" placeholder="25,000"></div>
                <div><label>Date</label><input name="invested_on" type="date" value="${esc(myInv?.invested_on || "")}"></div></div>
              <div class="grid2"><div><label>Cash returned ($)</label><input name="realized_usd" inputmode="decimal" value="${myInv ? myInv.realized_cents / 100 : "0"}"></div>
                <div><label>What it's worth today ($)</label><input name="paper_usd" inputmode="decimal" value="${myInv && myInv.paper_cents != null ? myInv.paper_cents / 100 : ""}" placeholder="Same as amount"></div></div>
              <label>Note</label><input name="note" maxlength="500" value="${esc(myInv?.note || "")}" placeholder="Via Wefunder, SAFE at $10M cap…">
              <div class="row" style="margin-top:14px"><button class="btn sm" type="submit">Save</button>${myInv ? '<button class="btn danger sm" type="button" id="uninvest">Remove</button>' : ""}</div>
              <div class="msg err"></div></form></details>
        </div></div>
      </div>
    </div>
    <div class="stack-lg" style="margin-top:18px">
      ${lookBackPanel(d, scores, r.outcome)}
      <div class="panel"><div class="ph"><h3>Updates and lessons</h3></div><div class="pb">
        <form id="updform" class="stack"><textarea name="body" required maxlength="4000" placeholder="${myInv ? "How's it going? Share an update or a lesson…" : "Share news, research notes or lessons…"}"></textarea>
          <div class="row"><button class="btn sm" type="submit">Post update</button><span class="msg err"></span></div></form>
        <div class="feed" style="margin-top:12px">${updates.length ? updates.map((u) => `<div class="u"><div class="small faint"><b style="color:var(--fg)">${esc(u.name)}</b> · ${ago(u.created_at)}${u.member_id !== state.me.id ? ` · ${reportBtn("update", u.id, d.id, u.member_id, u.name)}` : ""}</div><div class="prose" style="font-size:15px">${linkify(u.body)}</div></div>`).join("") : '<div class="small muted">No updates yet.</div>'}</div>
      </div></div>
    </div>
    ${!mine && state.me.role !== "observer" ? `<div class="callbar" id="callbar" aria-hidden="true"><span>Would you invest?</span><button type="button" data-pick="yes">Yes</button><button type="button" data-pick="no">No</button></div>` : ""}`;

  $$("[data-afteryes]").forEach((b) => (b.onclick = async () => {
    b.disabled = true;
    try { await api(`/api/deals/${d.id}/after-yes`, { met: b.dataset.afteryes === "1" }); toast("Saved"); await viewDeal(d.id); }
    catch (err) { b.disabled = false; toast(err.message); }
  }));
  $("#askintro")?.addEventListener("click", async (e) => {
    e.target.disabled = true;
    try { await api(`/api/deals/${d.id}/intro`, { note: $("#intronote")?.value || "" }); toast(`Sent to ${firstName(d.poster_name)}.`); await viewDeal(d.id); }
    catch (err) { e.target.disabled = false; toast(err.message); }
  });
  $$("[data-intro]").forEach((b) => (b.onclick = async () => {
    const accept = b.dataset.answer === "yes";
    if (accept && !(await ask(`Accept? You and ${b.dataset.name} each get the other's email address.`, "Accept"))) return;
    b.disabled = true;
    try { await api(`/api/deals/${d.id}/intro/${b.dataset.intro}/answer`, { accept }); toast(accept ? "Accepted. You both have each other's email now." : "Done. Nobody's email was shared."); await viewDeal(d.id); }
    catch (err) { b.disabled = false; toast(err.message); }
  }));
  $("#sharedeal").onclick = async () => {
    const url = `https://staghunts.com/app#/deals/${d.id}`;
    if (navigator.share) { try { await navigator.share({ title: d.company, text: `${d.company}: ${d.one_liner}`, url }); } catch {} return; }
    try { await navigator.clipboard.writeText(url); toast("Link copied. Paste it in the group chat."); } catch { await askText("Copy this link:", url, "Done"); }
  };

  const sf = $("#scoreform");
  const bar = $("#callbar");
  if (sf && bar) {
    const io = new IntersectionObserver(([e]) => bar.classList.toggle("away", e.isIntersecting), { rootMargin: "0px 0px -20% 0px" });
    io.observe($("#score"));
    $$("[data-pick]", bar).forEach((b) => (b.onclick = () => {
      const r = sf.querySelector(`input[name="yes"][value="${b.dataset.pick}"]`); r.checked = true;
      $("#score").scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(() => sf.querySelector('input[name="met"]')?.focus({ preventScroll: true }), 450);
    }));
  }
  if (sf) { wireScorecard(sf);
    sf.addEventListener("submit", async (e) => { e.preventDefault();
      if (!(await ask("Submit your call? It locks once it's in, and then you'll see everyone else's.", "Submit"))) return;
      submitting(sf, async () => { await api(`/api/deals/${d.id}/score`, scoreFromForm(formData(sf))); toast("Call saved");
        await viewDeal(d.id); $("#score")?.scrollIntoView(); }); }); }
  const inf = $("#invform");
  inf.addEventListener("submit", (e) => { e.preventDefault(); submitting(inf, async () => { await api(`/api/deals/${d.id}/invest`, formData(inf)); toast("Investment logged"); }); });
  $("#uninvest")?.addEventListener("click", async () => { if (await ask("Remove your investment from this deal?")) await api(`/api/deals/${d.id}/invest/delete`, {}); });
  const pf = $("#pledgeform");
  pf?.addEventListener("submit", (e) => { e.preventDefault(); submitting(pf, async () => {
    const res = await api(`/api/deals/${d.id}/pledge`, formData(pf));
    toast(res.locked ? "It locked in. The hunt is on." : pl.mine?.locked_at ? "Pledge raised" : "Pledge saved. Nobody sees it until it locks in.");
  }); });
  $("#unpledge")?.addEventListener("click", async () => { if (await ask("Take back your pledge?")) { await api(`/api/deals/${d.id}/pledge/withdraw`, {}); toast("Pledge taken back"); } });
  const of = $("#outcomeform");
  of?.addEventListener("submit", (e) => { e.preventDefault(); submitting(of, async () => {
    const f = formData(of); await api(`/api/deals/${d.id}/outcome`, f);
    toast(f.source ? "Outcome recorded" : "Reported. It counts once another member confirms it.");
  }); });
  $("#outcomeconfirm")?.addEventListener("click", async () => { await api(`/api/deals/${d.id}/outcome`, { action: "confirm" }); toast("Confirmed. The outcome now counts."); });
  $("#outcomewithdraw")?.addEventListener("click", async () => { await api(`/api/deals/${d.id}/outcome`, { action: "withdraw" }); toast("Withdrawn"); });
  for (const k of ["hunt", "lookback"]) if (location.hash.endsWith("#" + k)) setTimeout(() => $("#" + k)?.scrollIntoView({ block: "start" }), 50);
  const uf = $("#updform");
  uf.addEventListener("submit", (e) => { e.preventDefault(); submitting(uf, async () => { await api(`/api/deals/${d.id}/updates`, formData(uf)); uf.reset(); }); });
  $("#status")?.addEventListener("change", async (e) => { await api("/api/deals/" + d.id, { status: e.target.value }); toast("Status updated"); });
  $("#del")?.addEventListener("click", async () => {
    if (!(await ask(`Delete ${d.company} and all its calls, investments and discussion? This can't be undone.`))) return;
    await api(`/api/admin/deals/${d.id}/delete`, {}); location.hash = "#/deals";
  });
  if (location.hash.includes("#score") || location.hash.endsWith("#score")) $("#score")?.scrollIntoView();

  // Live: refresh the deal when someone scores/invests/updates
  live(async () => {
    // Don't yank the page out from under someone who is typing or has a half-written message
    const typingSomewhere = (document.activeElement && document.activeElement.closest("form")) || $$("textarea", $("#view")).some((t) => t.value.trim());
    if (typingSomewhere) { pendingRefresh = true; return; }
    const keepScroll = window.scrollY;
    await viewDeal(id);
    window.scrollTo(0, keepScroll);
  }, (ev) => ev.what === "deal" && ev.id === id && (ev.deleted ? (location.hash = "#/deals", false) : true));
}
// Invest straight with the company, then log it here
function investStrip(d) {
  if (!d.invest_url || state.me.role === "observer" || ["passed", "dead", "exited"].includes(d.status)) return "";
  const host = (() => { try { return new URL(d.invest_url).hostname.replace(/^www\./, ""); } catch { return ""; } })();
  return `<div class="investstrip"><div><b>Ready to invest?</b> <span class="muted">You invest straight with ${esc(d.company)}. Stag Hunt never holds or moves money.</span></div>
    <a class="btn" href="${esc(d.invest_url)}" target="_blank" rel="noopener noreferrer">Invest${host ? ` on ${esc(host)}` : ""} ↗</a></div>`;
}
// Milestone awards, like YouTube play buttons. Given once, kept for good. Honors only, never money.
// Six plaques, each an animal from hunting history or legend, rarer as the company gets bigger.
const PLAQUE = { hare: ["Hare", "$10M", "hare"], fox: ["Fox", "$50M", "fox"], boar: ["Boar", "$100M", "boar"],
  unicorn: ["Unicorn", "$1B", "stag"], black_swan: ["Black Swan", "$10B", "black"], white_stag: ["White Stag", "$100B", "white"] };
const PLAQUE_ORDER = ["white_stag", "black_swan", "unicorn", "boar", "fox", "hare"];   // best first
// A holographic plaque. The sheen follows the pointer (holoTilt). Small ones sit beside a name on the list.
function plaque(f, small) {
  const [name, amount, kind] = PLAQUE[f.outcome] || PLAQUE.unicorn;
  if (small) return `<span class="plq-s ${kind}" title="${name}: a company they shared first reached a ${amount} valuation">${name}</span>`;
  if (f.goal) return `<div class="plq ${kind} goal"><div class="plq-face"><div class="plq-kick">Stag Hunt</div><div class="plq-amt">${amount}</div><div class="plq-unit">valuation</div><div class="plq-name">${name}</div>
    <div class="plq-date">Share a company first.<br>When it's valued at ${amount}, this is yours.</div></div><div class="plq-holo" aria-hidden="true"></div></div>`;
  const co = f.company ? (f.id ? `<a href="#/deals/${esc(f.id)}">${esc(f.company)}</a>` : esc(f.company)) : "A company in another hunt";
  return `<div class="plq ${kind}"><div class="plq-face"><div class="plq-kick">Stag Hunt</div><div class="plq-amt">${amount}</div><div class="plq-unit">valuation</div><div class="plq-name">${name}</div>
    <div class="plq-co">${co}</div><div class="plq-date">Shared ${date(f.at)}${f.earned ? `<br>Earned ${date(f.earned)}` : ""}</div></div><div class="plq-holo" aria-hidden="true"></div></div>`;
}
function holoTilt(root) {
  root.querySelectorAll(".plq").forEach((el) => {
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.style.setProperty("--mx", x * 100 + "%"); el.style.setProperty("--my", y * 100 + "%");
      el.style.setProperty("--rx", (0.5 - y) * 10 + "deg"); el.style.setProperty("--ry", (x - 0.5) * 12 + "deg");
    });
    el.addEventListener("pointerleave", () => ["--mx", "--my", "--rx", "--ry"].forEach((k) => el.style.removeProperty(k)));
  });
}
const OUTCOME = { white_stag: "White Stag ($100B+ valuation)", black_swan: "Black Swan ($10B+ valuation)", unicorn: "Unicorn ($1B+ valuation)", boar: "Boar ($100M+ valuation)", fox: "Fox ($50M+ valuation)", hare: "Hare ($10M+ valuation)", breakout: "Breakout", on_track: "On track", struggling: "Struggling", dead: "Shut down" };
const goodOutcome = (o) => Object.hasOwn(PLAQUE, o) || o === "breakout" || o === "on_track";

function huntPanel(d, pl, myInv) {
  const closed = ["passed", "dead", "exited"].includes(d.status);
  const mine = pl.mine, lockedMe = mine && mine.locked_at;
  const brought = d.poster_id === state.me.id;
  const needOpts = [[0, "I'm in no matter what"], ...[1, 2, 3, 4, 5].map((k) => [k, `If at least ${k} other${k === 1 ? "" : "s"} are in`])];
  const first = pl.first && !brought
    ? `<div class="hunt-first"><b>${esc(pl.first.name)} brought this deal</b> and is in for <span class="mono">${usd(pl.first.amount_cents)}</span>. Their check comes first; the group fills the rest.</div>`
    : "";
  const status = pl.locked.length
    ? `<div class="hunt-locked"><div class="row between"><b>Locked in · ${pl.locked.length} member${pl.locked.length === 1 ? "" : "s"}</b><span class="mono">${usd(pl.locked_total)}</span></div>
        <div class="who" style="margin-top:8px">${pl.locked.map((p) => `<div class="w row between"><span>${esc(p.name)}${p.first ? ' <i class="faint">brought it</i>' : ""}</span><span class="mono small">${usd(p.amount_cents)}</span></div>`).join("")}</div></div>`
    : "";
  const waiting = pl.waiting
    ? `<div class="hunt-wait"><span class="num-big">${pl.waiting}</span><span>conditional pledge${pl.waiting === 1 ? "" : "s"} waiting${pl.next ? `. <b>${pl.next.more} more</b> would lock in ${pl.next.would_lock === 1 ? "one of them" : pl.next.would_lock === pl.waiting ? (pl.waiting === 2 ? "both" : "all " + pl.waiting) : pl.next.would_lock}.` : "."}</span></div>`
    : "";
  const mineLine = mine
    ? (lockedMe
        ? `<div class="hunt-mine ok"><b>You're locked in for ${usd(mine.amount_cents)}.</b> ${myInv ? "Investment logged. Thank you." : "Log your investment below once it's done."}</div>`
        : brought
          ? `<div class="hunt-mine"><b>Your check: ${usd(mine.amount_cents)}</b>, first in. You brought this deal, so your check comes before anyone else's and everyone can see it. It locks when the group does.</div>`
          : `<div class="hunt-mine"><b>Your pledge: ${usd(mine.amount_cents)}</b>, ${mine.need_others ? `if at least ${mine.need_others} other${mine.need_others === 1 ? "" : "s"} join` : "no matter what"}. Waiting. Only you can see this.</div>`)
    : "";
  const form = closed ? "" : `
    <details class="hunt-form"><summary class="small">${brought ? (mine ? (lockedMe ? "Raise my check" : "Change my check") : "Set your check first") : mine ? (lockedMe ? "Raise my pledge" : "Change my pledge") : "Make a pledge"}</summary>
      <form id="pledgeform" style="margin-top:8px">
        <div class="grid2"><div><label>Amount ($)</label><input name="amount_usd" inputmode="decimal" required value="${mine ? mine.amount_cents / 100 : ""}" placeholder="25,000"></div>
          ${lockedMe || brought ? "" : `<div><label>When</label><select name="need_others">${needOpts.map(([k, l]) => `<option value="${k}" ${(mine ? mine.need_others : 2) === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>`}</div>
        <div class="row" style="margin-top:12px"><button class="btn sm" type="submit">${mine ? "Save" : brought ? "Set my check" : "Pledge"}</button>${mine && !lockedMe ? '<button class="btn ghost sm" type="button" id="unpledge">Withdraw</button>' : ""}</div>
        <div class="msg err"></div></form></details>`;
  return `<div class="panel" id="hunt"><div class="ph"><h3>Pledges</h3></div><div class="pb stack">
    ${!pl.locked.length && !pl.waiting && !closed ? `<p class="small muted" style="margin:0">${brought ? "You brought this deal, so you set your check first and the group fills the rest. Then the others say what they'd put in <i>if enough others join</i>." : "Say what you'd put in <i>if enough others join</i>. Nobody sees names or amounts until a group locks in. Once it locks, everyone in it has pledged to the others."} By default, three in is a go.</p>` : ""}
    ${status}${first}${waiting}${mineLine}${form}
    ${closed && !pl.locked.length && !pl.waiting ? '<div class="small muted">This deal is closed.</div>' : ""}
  </div></div>`;
}

// Look back: anyone can report how a deal turned out. It counts once a second member
// confirms it, or right away with a public source link. Nobody grades their own deal.
function lookBackPanel(d, scores, o = {}) {
  const age = Date.now() / 1000 - d.created_at, due = age > 180 * 86400;
  const canReport = state.me.role !== "observer", pending = d.pending_outcome;
  if (!d.outcome && !pending && !canReport) return "";
  const form = canReport ? `<form id="outcomeform" class="stack" style="margin-top:12px">
      <div class="grid2"><div><label>How did it turn out?</label><select name="outcome" required><option value="">Pick one</option>${Object.entries(OUTCOME).map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></div>
        <div><label>One line on what happened</label><input name="note" maxlength="500" placeholder="Raised a Series A at 4x…"></div></div>
      <div><label>Public link, if there is one</label><input name="source" inputmode="url" maxlength="300" placeholder="News or funding announcement"></div>
      <div class="small muted">With a public link it counts right away. Without one, it counts once another member confirms it. The $ amounts are the company's value at a priced round or a sale after it was shared here, and need a public link.</div>
      <div class="row"><button class="btn sm" type="submit">Report</button></div><div class="msg err"></div></form>` : "";
  const calls = d.outcome ? `<div class="who">${scores.map((s) => { const right = !!s.yes === goodOutcome(d.outcome);
      return `<div class="w row between"><span>${esc(s.name)}</span><span class="row" style="gap:10px">${callPill(s)}<span class="pill ${right ? "hit" : "pass"}">${right ? "Called it" : "Missed"}</span></span></div>`; }).join("") || '<div class="small muted">Nobody made a call on this one.</div>'}</div>` : "";
  const source = d.outcome_source ? `<a href="${esc(d.outcome_source)}" target="_blank" rel="noopener">public source</a>` : "";
  const provenance = o.by_name ? `<div class="small muted" style="margin-bottom:8px">Reported by ${esc(firstName(o.by_name))}${o.confirmed_name ? `, confirmed by ${esc(firstName(o.confirmed_name))}` : source ? `, with a ${source}` : ""}.</div>` : "";
  const pendingBox = pending ? `<div class="notice" style="margin:${d.outcome ? "12px 0 0" : "0"}"><b>${o.mine_pending ? "You reported" : esc(firstName(o.pending_name || "A member")) + " reports"}: ${OUTCOME[pending]}.</b>${d.pending_note ? " " + esc(d.pending_note) : ""}
      <div class="small muted" style="margin-top:4px">${o.mine_pending ? "It counts once another member confirms it." : "It counts once another member confirms it. Do you know this to be true?"}</div>
      <div class="row" style="margin-top:8px;gap:8px">${o.mine_pending ? '<button class="btn ghost sm" type="button" id="outcomewithdraw">Withdraw</button>' : canReport ? '<button class="btn sm" type="button" id="outcomeconfirm">Confirm</button>' : ""}</div></div>` : "";
  const pill = d.outcome ? `<span class="pill ${goodOutcome(d.outcome) ? "hit" : "pass"}">${OUTCOME[d.outcome]}</span>` : pending ? '<span class="pill prom">Needs a second member</span>' : due ? '<span class="pill prom">Due</span>' : "";
  const intro = d.outcome ? `${d.outcome_note ? `<div class="prose" style="font-size:15px;margin-bottom:10px">${esc(d.outcome_note)}</div>` : ""}${provenance}<div class="small muted" style="margin-bottom:8px">A yes counts as a good call if the company became a unicorn, broke out, or is on track, and a no counts if it struggled or shut down.</div>${calls}`
    : pending ? "" : `<p class="small muted" style="margin:0">${due ? "It's been six months. If you know how it went, report it, and everyone's yes or no gets checked against what actually happened." : "Once anyone knows how it went, they report it here, and a second member confirms. Then every yes and no gets checked against the result."}</p>`;
  const reportLabel = d.outcome || pending ? "Report something different" : "Report how it turned out";
  const reportBlock = form && !o.mine_pending ? `<details${!d.outcome && !pending && due ? " open" : ""}><summary class="small" style="cursor:pointer;color:var(--accent);margin-top:10px">${reportLabel}</summary>${form}</details>` : "";
  return `<div class="panel" id="lookback"><div class="ph"><h3>Look back</h3>${pill}</div><div class="pb">${intro}${pendingBox}${reportBlock}</div></div>`;
}

let pendingRefresh = false;
document.addEventListener("focusout", () => { if (pendingRefresh && !$$("textarea", $("#view")).some((t) => t.value.trim())) { pendingRefresh = false; setTimeout(() => state.refresh && state.refresh({ what: "deal", id: (location.hash.match(/[0-9a-f-]{36}/) || [])[0] }), 300); } });

// Members
// Each hunt's page shows its members with their record.
// members: rows from /api/members (same privacy rules: only people who share a hunt with you), plus .lead.
function recordTable(members) {
  const rated = members.some((m) => "rating" in m);
  const ratingCell = (m) => !("rating" in m) ? "–" : m.rating == null ? '<span class="faint">–</span>'
    : `${m.rating}${m.rating_new ? ` <span class="faint small" title="Fewer than 10 calls with a known outcome">new</span>` : ""}`;
  return `
    <div class="tablewrap"><table class="mtable"><thead><tr><th>Member</th><th class="num" title="Deals brought to the group">Deals</th><th class="num" title="Share of other members' deals at their check size they've said yes or no to">Calls made</th><th class="num" title="Pledges they followed through on">Pledges kept</th><th class="num" title="A yes on a company that did well, or a no on one that didn't">Good calls</th>${rated ? '<th class="num" title="A chess-style rating of their calls on deals with a known outcome">Rating</th>' : ""}<th class="num">Invested</th></tr></thead><tbody>
    ${members.map((m) => {
      const called = m.scores_possible ? `${Math.min(100, Math.round((m.scores_on_others / m.scores_possible) * 100))}%` : "–";
      // On a phone the numbers sit under the name instead of in columns
      const line = [`${m.deals_posted} deal${m.deals_posted === 1 ? "" : "s"}`, m.scores_possible && `${called} called`, m.calls && `${m.calls_right} of ${m.calls} good calls`, m.rating != null && `rating ${m.rating}${m.rating_new ? " (new)" : ""}`, m.invested_cents && `${usd(m.invested_cents)} in`].filter(Boolean).join(" · ");
      return `<tr class="rowlink" data-go="#/members/${esc(m.id)}"><td><a class="row" style="flex-wrap:nowrap;text-decoration:none;color:inherit" href="#/members/${esc(m.id)}">${avatar(m.name, m.id)}<div><div class="co">${esc(m.name)} ${m.lead ? '<span class="pill">Lead</span>' : ""}</div><div class="sub">${esc(m.headline || "")}</div><div class="sub mline">${line}</div></div></a></td>
        <td class="num">${m.deals_posted}${m.deals_30d ? ` <span class="faint small">+${m.deals_30d}</span>` : ""}</td>
        <td class="num">${called}</td>
        <td class="num">${m.pledges_locked ? `${m.pledges_kept} of ${m.pledges_locked}` : "–"}</td>
        <td class="num">${m.calls ? `${m.calls_right} of ${m.calls}` : "–"}</td>
        ${rated ? `<td class="num">${ratingCell(m)}</td>` : ""}
        <td class="num">${m.invested_cents ? usd(m.invested_cents) : "–"}</td></tr>`;
    }).join("")}</tbody></table></div>
    <div class="repkey small">
      <div><b>Deals</b> brought to the group (<span class="faint">+n</span> this month)</div>
      <div><b>Calls made</b>: share of other members' deals at their check size they've said yes or no to since joining</div>
      <div><b>Pledges kept</b>: pledges they followed through on</div>
      <div><b>Good calls</b>: a yes on a company that did well, or a no on one that didn't</div>
      ${rated ? `<div><b>Rating</b>: a chess-style rating of calls on deals with a known outcome. Everyone starts at 1200. When two members called a deal differently, the one who was right takes points from the one who wasn't, more for beating a higher rating. Marked new under 10 calls. Only people in your hunts see it, and it never changes which deals anyone sees.</div>` : ""}
      </div>`;
}

// Try a round: a practice round with made-up deals.
// It saves nothing and calls no API. It follows the real rules: a call locks; when two members called a deal differently,
// the one who was right takes points (equal ratings, K 32: 16 each); hunts play board by board.
const TRY_COS = [["Tidewell", "Batteries that store solar power for apartment buildings"], ["Ledgerly", "Bookkeeping that runs itself for small shops"],
  ["Northpaw", "Vet visits by video for farms"], ["Quillo", "Tutoring in any language, matched in a minute"], ["Brightseed", "Seeds bred to grow with less water"],
  ["Harbor Health", "Home checkups for people over 70"], ["Kilnworks", "Low-heat cement for builders"], ["Openroute", "Delivery routes planned for small fleets"]];
const TRY_OUT = ["unicorn", "breakout", "on_track", "struggling", "dead"];
function tryRound(root) {
  if (!root) return;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const outcome = () => { const r = Math.random(); return r < .08 ? "unicorn" : r < .3 ? "breakout" : r < .52 ? "on_track" : r < .75 ? "struggling" : "dead"; };
  const deals = [...TRY_COS].sort(() => Math.random() - .5).slice(0, 3).map(([name, line]) => ({ name, line, out: outcome(), others: [Math.random() < .5, Math.random() < .5], call: null }));
  let rating = 1200;
  const rank = (o) => TRY_OUT.length - 1 - TRY_OUT.indexOf(o);
  const draw = () => {
    const done = deals.filter((d) => d.call !== null).length;
    const cur = deals.find((d) => d.call === null);
    const card = (d) => { const right = d.call === goodOutcome(d.out);
      const diff = d.others.filter((o) => o !== d.call).length;
      return `<div class="trycard"><div><b>${esc(d.name)}</b> <span class="muted small">${esc(d.line)}</span></div>
        <div class="small" style="margin-top:4px">You said <b>${d.call ? "yes" : "no"}</b> · locked. It turned out: <span class="pill${goodOutcome(d.out) ? " hit" : ""}">${OUTCOME[d.out]}</span>
        ${right ? "Your call was right." : "Your call was wrong."} ${diff ? `${diff} of the 2 others called it differently: ${right ? "+" : "−"}${16 * diff}.` : "The 2 others called it the same way: no change."}</div></div>`; };
    let html = `<div class="small faint" style="margin:10px 0">A practice round with made-up companies. Nothing is saved. Your practice rating: <b>${rating}</b></div>`;
    html += deals.filter((d) => d.call !== null).map(card).join("");
    if (cur) html += `<div class="trycard now"><div class="small faint">Deal ${done + 1} of 3, shared by another member</div><div style="margin-top:4px"><b>${esc(cur.name)}</b> <span class="muted small">${esc(cur.line)}</span></div>
      <div style="margin:10px 0 4px">Would you invest?</div><div class="row" style="gap:8px"><button class="btn sm" data-c="1">Yes</button><button class="btn ghost sm" data-c="0">No</button></div></div>`;
    else {
      const mine = deals.map((d) => d.out), theirs = [outcome(), outcome()];
      let w = 0, dr = 0, l = 0; for (const a of mine) for (const b of theirs) { const x = rank(a) - rank(b); if (x > 0) w++; else if (x < 0) l++; else dr++; }
      const score = (w + dr / 2) / (w + dr + l), gain = Math.round(32 * (score - .5));
      html += `<div class="trycard"><div><b>Season match</b> <span class="muted small">your hunt's three deals against another hunt's two</span></div>
        <div class="small" style="margin-top:4px">Their deals: ${theirs.map((o) => `<span class="pill${goodOutcome(o) ? " hit" : ""}">${OUTCOME[o]}</span>`).join(" ")}</div>
        <div style="margin-top:6px">${score > .5 ? "Your hunt won" : score < .5 ? "Your hunt lost" : "A draw"}: boards ${w} won, ${dr} drawn, ${l} lost. Hunt rating 1200 → <b>${1200 + gain}</b>.</div>
        <div class="small muted" style="margin-top:6px">${score > .5 ? "Win the most at the end of the season, on December 31, and your hunt could be Hunt of the Season." : "Every new season starts fresh on January 1."}
        ${mine.includes("unicorn") ? " One of your deals became a unicorn: whoever shared it first could be Stag of the Season." : ""} Awards are honors, never money.</div>
        <button class="btn ghost sm" style="margin-top:10px" id="tryagain">Play again</button></div>`;
    }
    root.innerHTML = html;
    root.querySelectorAll("[data-c]").forEach((b) => b.addEventListener("click", () => {
      const d = deals.find((x) => x.call === null); d.call = b.dataset.c === "1";
      const right = d.call === goodOutcome(d.out); rating += (right ? 16 : -16) * d.others.filter((o) => o !== d.call).length; draw(); }));
    const again = root.querySelector("#tryagain"); if (again) again.addEventListener("click", () => tryRound(root));
  };
  draw();
}

// The Stag List
// Members only, and only you and people in your hunts. Ranks judgment with the number of deals beside it.
// Until any outcome is known, a short made-up list shows what it will
// look like. Clearly marked Sample: invented members, no companies, no real results.
function sampleStags() {
  const rows = [["Member A", 3, 4, ["unicorn", "fox"]], ["Member B", 2, 3, ["boar"]], ["Member C", 1, 2, ["hare"]]];
  return `<div class="panel slsample"><div class="ph"><h3>What the Stag List will look like</h3><span class="pill">Sample</span></div><div class="pb">
    <p class="small muted" style="margin:0 0 10px">Made up, to show how it works. These members and results aren't real.</p>
    <div class="sllist">${rows.map(([name, good, n, ps], i) => `<div class="slrow"><div class="slrank">${i + 1}</div>${avatar(name, "sample-" + i)}<div class="grow">
      <span class="slname">${name}</span><div style="margin-top:6px">${ps.map((o) => plaque({ outcome: o }, true)).join(" ")}</div></div>
      <div class="slright"><div class="slpct">${Math.round((good / n) * 100)}%</div><div class="small faint">${good} of ${n} went well</div></div></div>`).join("")}</div>
  </div></div>`;
}
async function viewStags(_, seq) {
  const g = await api("/api/game");
  if (seq !== renderSeq) return;
  const N = g.rank_at, me = g.me;
  const pct = (a, n) => (n ? Math.round((a / n) * 100) + "%" : "–");
  const who = (x) => `<a class="row" style="flex-wrap:nowrap;text-decoration:none;color:inherit" href="#/members/${esc(x.id)}">${avatar(x.name, x.id)}<div class="co">${esc(x.name)}${x.id === state.me.id ? ' <span class="faint small">you</span>' : ""}</div></a>`;
  const feats = (x) => [x.contrarian && `<span class="pill" title="Said yes when most of the others said no, and it went well">Contrarian${x.contrarian > 1 ? " ×" + x.contrarian : ""}</span>`,
    x.earliest && `<span class="pill" title="Shared it at the idea or pre-seed stage, and it reached $1 billion or more">Earliest${x.earliest > 1 ? " ×" + x.earliest : ""}</span>`,
    x.title && `<span class="pill prom">${esc(x.title)}</span>`,
    x.streak && x.streak.current >= 1 && `<span class="pill prom" title="Months in a row with at least one deal shared">${x.streak.current}-month streak</span>`,
    x.streak && x.streak.current < 1 && x.streak.best >= 2 && `<span class="pill" title="Most months in a row with at least one deal shared">Best streak: ${x.streak.best} months</span>`].filter(Boolean).join(" ");
  const anyOutcome = g.list.some((x) => x.shared || x.n);
  // Laid out like a magazine ranking.
  const ranked = g.list.filter((x) => x.ranked), unranked = g.list.filter((x) => !x.ranked);
  const top = ranked[0] || null;
  const best = (x) => { const f = (x.first || [])[0]; if (!f) return "";
    return `${f.company ? `<a href="#/deals/${esc(f.id)}">${esc(f.company)}</a>` : "a company in another hunt"}, sealed ${date(f.at)}${x.first.length > 1 ? ` <span class="faint">and ${x.first.length - 1} more</span>` : ""}`; };
  // One small plaque per tier a member holds, best first, with a count when there are more.
  const plaques = (x) => PLAQUE_ORDER.map((o) => { const k = (x.first || []).filter((f) => (f.outcome || "unicorn") === o).length;
    return k ? plaque({ outcome: o }, true).replace("</span>", `${k > 1 ? " ×" + k : ""}</span>`) : ""; }).filter(Boolean).join(" ");
  const entry = (x, n) => `<div class="slrow"><div class="slrank">${n == null ? "–" : n}</div>${avatar(x.name, x.id)}<div class="grow">
      <a class="slname" href="#/members/${esc(x.id)}">${esc(x.name)}</a>${x.id === state.me.id ? ' <span class="faint small">you</span>' : ""}
      ${best(x) ? `<div class="slline">First to call ${best(x)}</div>` : ""}
      ${feats(x) || plaques(x) ? `<div style="margin-top:6px">${plaques(x)} ${feats(x)}</div>` : ""}</div>
    <div class="slright">${x.ranked ? `<div class="slpct">${pct(x.shared_good, x.shared)}</div><div class="small faint">${x.shared_good} of ${x.shared} went well</div>`
      : `<div class="small faint">${x.shared} of ${N} known outcomes</div>`}
      <div class="small faint">${x.stags ? `${x.stags} ${x.stags === 1 ? "plaque" : "plaques"}` : ""}${x.stags && x.rating != null ? " · " : ""}${x.rating != null ? `rating ${x.rating}${x.rating_ranked ? "" : " (new)"}` : ""}</div></div></div>`;
  // Season awards and the hunt league. Honors only: no prizes, no money.
  const LG = g.league || { hunts: [], matches: [], awards: [] };
  const huntLabel = (h) => h ? `${h.mine ? "<b>" : ""}${esc(h.name)}${h.mine ? '</b> <span class="faint small">yours</span>' : ""}` : "";
  const dealLabel = (d) => `${d.company ? `<a href="#/deals/${esc(d.id)}">${esc(d.company)}</a>` : '<span class="muted">A deal in that hunt</span>'} <span class="pill${goodOutcome(d.outcome) ? " hit" : ""}">${OUTCOME[d.outcome] || esc(d.outcome)}</span>`;
  const seasonsWithAwards = [...new Set(LG.awards.map((a) => a.season))];
  const awardsHtml = `<div class="slsub" style="margin-top:8px">Season awards</div><div class="slawards">${seasonsWithAwards.length ? seasonsWithAwards.map((y) => {
      const list = LG.awards.filter((a) => a.season === y), fin = list[0].final;
      return `<div class="slaward-season"><div class="slaward-y">Hunting Season ${y}${fin ? "" : ' <span class="faint small">so far</span>'}</div>${list.map((a) => `<div class="slaward"><span class="sltrophy" aria-hidden="true">${fin ? "★" : "☆"}</span><div><div class="slaward-name">${esc(a.award)}</div><div>${
        a.award === "Hunt of the Season" ? huntLabel(a.hunt)
        : a.award === "Caller of the Season" ? `${a.member && a.member.name ? `<a href="#/members/${esc(a.member.id)}">${esc(a.member.name)}</a>` : '<span class="muted">A member outside your hunts</span>'} <span class="faint small">+${a.gain} rating</span>`
        : `${a.member && a.member.name ? `<a href="#/members/${esc(a.member.id)}">${esc(a.member.name)}</a>` : '<span class="muted">A member</span>'}${a.hunt ? ` of ${huntLabel(a.hunt)}` : ""}, first to call ${a.deal && a.deal.company ? `<a href="#/deals/${esc(a.deal.id)}">${esc(a.deal.company)}</a>` : "a stag"}`}</div></div></div>`).join("")}</div>`; }).join("")
    : '<div class="faint">Awards are given each season once outcomes are known: Hunt of the Season, Caller of the Season, and Stag of the Season for every member who shared a future unicorn first.</div>'}</div>`;
  let hr = 0;
  const leagueHtml = `<div class="slsub" style="margin-top:22px">Hunt league</div>
    <div class="small faint" style="margin-bottom:6px">Hunts play like chess teams. Each season, every deal one hunt shared is set against every deal the other shared, and the better outcome wins the board. Tap a hunt to see its matches.</div>
    <div class="sllist">${LG.hunts.length ? LG.hunts.map((h) => {
      const ms = LG.matches.filter((m) => m.a.id === h.id || m.b.id === h.id);
      return `<details class="lgrow"><summary class="slrow"><div class="slrank">${h.ranked ? ++hr : "–"}</div><div class="grow"><span class="slname">${huntLabel(h)}</span>
        ${h.wins.length ? `<div style="margin-top:4px">${h.wins.map((y) => `<span class="pill prom">Season ${y} winner</span>`).join(" ")}</div>` : ""}</div>
        <div class="slright"><div class="slpct">${h.rating}</div><div class="small faint">${h.season ? `${h.season > 0 ? "+" : ""}${h.season} this season · ` : ""}${h.w} won · ${h.d} drawn · ${h.l} lost</div><div class="small faint">${h.n} known outcomes${h.ranked ? "" : ` · ranked at ${N}`}</div></div></summary>
        <div class="lgmatches">${ms.length ? ms.map((m) => { const us = m.a.id === h.id ? m.a : m.b, them = m.a.id === h.id ? m.b : m.a;
          const w = m.a.id === h.id ? m.w : m.l, l = m.a.id === h.id ? m.l : m.w, res = !m.winner ? "Drew with" : m.winner === h.id ? "Beat" : "Lost to";
          return `<details class="lgmatch"><summary><b>${res}</b> ${huntLabel(them)} <span class="faint small">Season ${m.season} · boards ${w}–${m.d}–${l}</span></summary>
            <div class="lgboards"><div><div class="slaward-name">${esc(us.name)}</div>${us.deals.map((d) => `<div>${dealLabel(d)}</div>`).join("")}</div>
            <div><div class="slaward-name">${esc(them.name)}</div>${them.deals.map((d) => `<div>${dealLabel(d)}</div>`).join("")}</div></div></details>`; }).join("")
          : '<div class="faint small">No matches yet. A hunt plays once it and another hunt both have outcomes in the same season.</div>'}</div></details>`; }).join("")
      : '<div class="faint" style="padding:10px 0">No hunt has a known outcome yet.</div>'}</div>`;
  // Before you hold any, the three plaques show softly as ones to earn.
  const firstCalls = `<div class="plqs">${me.first.length ? me.first.map((f) => plaque(f)).join("") : [...PLAQUE_ORDER].reverse().map((o) => plaque({ outcome: o, goal: true })).join("")}</div>`;
  const progress = (have, label) => have >= N ? "" : `<div class="small" style="margin-top:6px">${label}: <b>${have} of ${N}</b> known outcomes until you're ranked.</div>
    <div style="height:6px;border-radius:3px;background:var(--line,#e5e0d5);margin-top:4px;overflow:hidden"><div style="height:100%;width:${Math.round((have / N) * 100)}%;background:var(--gold,#c9a877)"></div></div>`;
  $("#view").innerHTML = `<style>.slmast{text-align:center;padding:8px 0 22px;border-bottom:2px solid var(--fg);margin-bottom:22px}
    .slkick{font:600 11px/1 var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--gold-ink)}
    .slmast h1{font-size:clamp(44px,7vw,68px);margin:10px 0 8px}
    .sldek{font:19px/1.45 var(--serif);color:var(--muted);max-width:560px;margin:0 auto}
    .slmeta{font-size:12px;color:var(--faint);margin-top:12px}
    .sltop{display:flex;gap:22px;align-items:center;padding:22px;border:1px solid var(--gold-line);border-radius:var(--r);background:var(--panel);margin-bottom:18px;position:relative}
    .slno{position:absolute;top:-11px;left:22px;background:var(--bg);padding:0 8px;font:600 11px/22px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--gold-ink)}
    .slname{font:500 23px/1.2 var(--serif);color:var(--fg);text-decoration:none}.slname.big{font-size:34px}.slname:hover{text-decoration:underline}
    .slline{font:17px/1.4 var(--serif);color:var(--muted);margin-top:3px}
    .slstats{display:flex;flex-wrap:wrap;gap:6px 18px;margin-top:8px;font-size:14px;color:var(--muted)}.slstats b{color:var(--fg);font:500 20px var(--serif)}
    .sllist{margin-bottom:22px}
    .slrow{display:flex;gap:14px;align-items:center;padding:14px 4px;border-bottom:1px solid var(--line)}
    .slrank{font:500 34px/1 var(--serif);color:var(--gold);width:48px;text-align:right;flex:none}
    .slright{text-align:right;flex:none;min-width:110px}.slpct{font:500 26px/1 var(--serif)}
    .sllist.quiet .slrank{color:var(--faint);font-size:24px}.sllist.quiet .slname{font-size:20px}
    .slsub{font:600 11px/1 var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--muted);margin:6px 0 4px}
    .slhow{border:1px solid var(--line);border-radius:var(--r);background:var(--panel);padding:12px 16px;margin-bottom:22px}.slhow>summary{cursor:pointer;font:500 19px var(--serif)}
    .slhow video{width:100%;height:auto;margin-top:12px;border-radius:6px;background:#000}.trycard{border-top:1px solid var(--line);padding:12px 0}.trycard.now{border:1px solid var(--gold-line);border-radius:8px;padding:12px 14px;margin-top:8px}
    .slawards{display:grid;gap:12px;margin:8px 0 4px}.slaward-season{border:1px solid var(--line);border-radius:var(--r);background:var(--panel);padding:14px 16px}
    .slaward-y{font:500 20px var(--serif);margin-bottom:6px}.slaward{display:flex;gap:10px;align-items:flex-start;padding:6px 0;border-top:1px solid var(--line)}
    .sltrophy{color:var(--gold);font-size:20px;line-height:1.2;width:20px;text-align:center}.slaward-name{font:600 11px/1.6 var(--mono);letter-spacing:.1em;text-transform:uppercase;color:var(--gold-ink)}
    .plqs{display:flex;flex-wrap:wrap;gap:14px;margin-top:10px;perspective:800px}
    .plq{position:relative;width:142px;aspect-ratio:4/5;border-radius:14px;overflow:hidden;transform:rotateX(var(--rx,0deg)) rotateY(var(--ry,0deg));transition:transform .25s ease-out;box-shadow:0 10px 24px -12px rgba(20,36,74,.45)}
    .plq.hare{background:linear-gradient(150deg,#f4e1d2,#c98f68 55%,#8a5232);color:#3b1f0e}
    .plq.fox{background:linear-gradient(150deg,#f8dcc0,#d98848 55%,#9a4618);color:#3a1806}
    .plq.boar{background:linear-gradient(150deg,#f1f2f4,#aeb3bb 55%,#6e747e);color:#1b2230}
    .plq.stag{background:linear-gradient(150deg,#f3e6c4,#c9a877 55%,#8a6a2e);color:#3a2a0e}
    .plq.white{background:linear-gradient(150deg,#ffffff,#f3efe4 55%,#d9cfb5);color:#3a2a0e;border:1.5px solid var(--gold-line)}
    .plq.black{background:linear-gradient(150deg,#2a2d35,#0b0c10 60%,#000);color:#f4f4f6}
    .plq-face{position:relative;z-index:1;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:14px 12px;gap:2px}
    .plq-kick{font:600 9px/1 var(--mono);letter-spacing:.22em;text-transform:uppercase;opacity:.7}
    .plq-amt{font:500 36px/1.05 var(--serif);margin-top:8px}
    .plq-unit{font:italic 400 14px/1 var(--serif);opacity:.75;margin-bottom:6px}
    .plq-name{font:600 11px/1.4 var(--mono);letter-spacing:.16em;text-transform:uppercase;margin-bottom:10px}
    .plq-co{font:500 15px/1.25 var(--serif)}.plq-co a{color:inherit}
    .plq-date{font-size:11px;opacity:.7;margin-top:4px;line-height:1.4}
    .plq-holo{position:absolute;inset:0;pointer-events:none;mix-blend-mode:color-dodge;opacity:.55;
      background:radial-gradient(circle at var(--mx,30%) var(--my,20%),rgba(255,255,255,.8),transparent 38%),
        linear-gradient(115deg,transparent 20%,#ff8bd0 32%,#8be3ff 42%,#b8ff9a 52%,#ffe48b 62%,transparent 75%);
      background-size:100% 100%,220% 220%;background-position:0 0,var(--mx,30%) var(--my,30%);transition:background-position .2s}
    .plq.black .plq-holo{opacity:.22}.plq.goal{opacity:.6;box-shadow:none}.plq.goal:hover{opacity:.85}
    .plq-s{display:inline-block;font:600 10.5px/1 var(--mono);letter-spacing:.12em;text-transform:uppercase;padding:5px 9px;border-radius:999px;vertical-align:middle;
      background:linear-gradient(110deg,var(--a),var(--b) 45%,var(--sh,#fff8) 50%,var(--b) 55%,var(--a));background-size:250% 100%;animation:plqs 6s linear infinite}
    .plq-s.hare{--a:#ecd2bf;--b:#c98f68;color:#3b1f0e}.plq-s.fox{--a:#f3cfa9;--b:#d98848;color:#3a1806}.plq-s.boar{--a:#e6e8eb;--b:#aeb3bb;color:#1b2230}.plq-s.stag{--a:#e9d6a6;--b:#c9a877;color:#3a2a0e}.plq-s.white{--a:#ffffff;--b:#f1ebdc;color:#3a2a0e;box-shadow:inset 0 0 0 1px var(--gold-line)}.plq-s.black{--a:#2a2d35;--b:#0b0c10;--sh:#5a5f6b;color:#f4f4f6}
    @keyframes plqs{to{background-position:-250% 0}}
    @media(prefers-reduced-motion:reduce){.plq{transition:none;transform:none}.plq-s{animation:none}}
    .lgrow>summary{list-style:none;cursor:pointer}.lgrow>summary::-webkit-details-marker{display:none}.lgrow[open]>summary{border-bottom-color:transparent}
    .lgmatches{padding:4px 0 14px 62px;border-bottom:1px solid var(--line)}.lgmatch{padding:6px 0}.lgmatch>summary{cursor:pointer}
    .lgboards{display:grid;grid-template-columns:1fr 1fr;gap:16px;padding:8px 0 4px 18px;font-size:14px}.lgboards>div>div{padding:2px 0}
    @media(max-width:640px){.lgmatches{padding-left:0}.lgboards{grid-template-columns:1fr;padding-left:0}}
    @media(max-width:640px){.sltop{flex-direction:column;text-align:center}.sltop .slstats{justify-content:center}.slrank{width:30px;font-size:26px}.slrow .avatar{display:none}.slright{min-width:0;max-width:38%}.slname.big{font-size:28px}}
    @media(max-width:640px){.gtable th:not(:first-child),.gtable td:not(:first-child){display:table-cell}.gtable{font-size:14px}.gtable th,.gtable td{padding:8px 6px}.gtable .avatar{display:none}}</style>
    <div class="slmast"><div class="slkick">Hunting Season ${g.season}</div><h1>The Stag List</h1>
      <div class="sldek">The members who found great companies first. Every deal is sealed with the date it was shared, so nobody can claim a call after the fact.</div>
      <div class="slmeta">${ranked.length} ranked · ${unranked.length} on the way · ranked by the share of their deals that went well</div><div style="margin-top:14px">${tourBtn("stags")}</div></div>
    <details class="slhow" id="slhow"><summary>How the game works: try a round</summary>
      <div id="tryit"></div></details>
    ${top ? `<div class="sltop"><div class="slno">No. 1</div>${avatar(top.name, top.id, "xl")}<div class="grow">
      <a class="slname big" href="#/members/${esc(top.id)}">${esc(top.name)}</a>${top.id === state.me.id ? ' <span class="faint small">you</span>' : ""}
      <div class="slline">${best(top) ? `First to call ${best(top)}` : ""}</div>
      <div class="slstats"><span><b>${pct(top.shared_good, top.shared)}</b> went well</span><span><b>${top.shared}</b> shared</span><span><b>${top.stags || 0}</b> ${top.stags === 1 ? "plaque" : "plaques"}</span>${top.rating != null ? `<span>rating <b>${top.rating}</b></span>` : ""}</div>
      ${feats(top) ? `<div style="margin-top:10px">${feats(top)}</div>` : ""}</div></div>` : ""}
    ${anyOutcome ? "" : `<div class="notice" style="margin-bottom:16px">No outcomes are known yet. The list fills in as companies raise again, sell or shut down, which can take years.</div>${sampleStags()}`}
    <div class="sllist">${ranked.slice(top ? 1 : 0).map((x, i) => entry(x, i + (top ? 2 : 1))).join("")}</div>
    ${unranked.length ? `<div class="slsub">Not enough results yet</div><div class="sllist quiet">${unranked.map((x) => entry(x, null)).join("")}</div>` : ""}
    ${awardsHtml}
    ${leagueHtml}
    ${(() => { const T = g.together; if (!T) return ""; const done = T.shared >= T.goal;
      return `<div class="panel" style="margin-bottom:16px"><div class="ph"><h3>Hunting Season ${g.season}: together</h3></div><div class="pb">
      <div style="font-size:1.15em"><b>${T.shared}</b> ${T.shared === 1 ? "deal" : "deals"} shared together this season${done ? ". Goal reached; every deal past it is a bonus." : `, of a goal of <b>${T.goal}</b>.`}</div>
      <div style="height:10px;border-radius:5px;background:var(--line,#e5e0d5);margin-top:8px;overflow:hidden"><div style="height:100%;width:${Math.min(100, Math.round((T.shared / T.goal) * 100))}%;background:var(--gold,#c9a877)"></div></div>
      <div class="small faint" style="margin-top:6px">The goal is one deal a month each, for the ${T.members} ${T.members === 1 ? "member" : "members"} of your hunts. Every deal anyone shares moves it.</div></div></div>`; })()}
    <div class="panel" style="margin-bottom:16px"><div class="ph"><h3>You</h3></div><div class="pb">
      <div>${me.ranked ? `Ranked: <b>${pct(me.shared_good, me.shared)}</b> of the ${me.shared} deals you shared went well.` : `You've shared ${me.shared} deal${me.shared === 1 ? "" : "s"} with a known outcome.`}
        ${me.rating != null ? ` Call rating <b>${me.rating}</b>${me.title ? `, <b>${esc(me.title)}</b>` : ""}.` : ""}</div>
      ${feats(me) ? `<div style="margin-top:8px">${feats(me)}</div>` : ""}
      ${(() => { const k = me.streak || { current: 0, best: 0, this_month: false };
        return `<div style="margin-top:10px">${k.current ? `Sharing streak: <b>${k.current} ${k.current === 1 ? "month" : "months"}</b>.${k.this_month ? " This month counts." : ` Share a deal this month to make it ${k.current + 1}.`}`
          : `Share a deal this month to start a sharing streak.${k.best >= 2 ? ` Your best so far: ${k.best} months.` : ""}`} <a href="#/deals/new">Share a deal</a></div>`; })()}
      ${progress(me.shared, "The Stag List")}${progress(me.n, "Your call rating")}
      <div style="margin-top:14px"><b>${me.first.length ? "Your plaques" : "Plaques to earn"}</b></div>${firstCalls}
    </div></div>
    <div class="panel" style="margin-bottom:16px"><div class="ph"><h3>Hunting Season ${g.season}</h3></div><div class="pb">
      ${g.seasonList.length ? `<div class="tablewrap"><table class="mtable gtable"><thead><tr><th class="num">#</th><th>Member</th><th class="num" title="Change in call rating from outcomes known this season">Points</th><th class="num" title="Calls with an outcome known this season">Calls</th></tr></thead><tbody>
        ${g.seasonList.map((x, i) => `<tr><td class="num">${i + 1}</td><td>${who(x)}</td><td class="num">${x.season > 0 ? "+" : ""}${x.season}</td><td class="num">${x.season_n}</td></tr>`).join("")}</tbody></table></div>`
        : '<div class="faint">No outcomes known this season yet.</div>'}
      <div class="small faint" style="margin-top:6px">Each year is one season. It starts fresh on January 1; the all-time list above keeps everything.</div></div></div>
    <div class="panel" style="margin-bottom:16px"><div class="ph"><h3>Head to head</h3></div><div class="pb">
      ${g.h2h.length ? `<div class="tablewrap"><table class="mtable gtable"><thead><tr><th>Against</th><th class="num">You won</th><th class="num">They won</th></tr></thead><tbody>
        ${g.h2h.map((r) => `<tr><td>${who({ id: r.member, name: r.name })}</td><td class="num">${r.won}</td><td class="num">${r.lost}</td></tr>`).join("")}</tbody></table></div>`
        : '<div class="faint">When you and another member call a deal differently, and the outcome is known, it shows here.</div>'}</div></div>
    <div class="repkey small">
      <div><b>Ranked</b> once ${N} of the deals someone shared have a known outcome. Until then it shows their count, not a rank, so luck isn't mistaken for skill.</div>
      <div><b>Went well</b>: reached $1 billion or more, broke out, or is on track. Ranking is by this share, not by how many deals someone shares.</div>
      <div><b>Plaques</b>: when a company you shared first reaches a valuation at a priced round or a sale after you shared it, you earn a plaque. It goes by valuation, not revenue: $10 million, a Hare; $50 million, a Fox; $100 million, a Boar; $1 billion, a Unicorn; $10 billion, a Black Swan; $100 billion, a White Stag. Each is reported with a public source by a member who didn't share it, and is given once and kept for good.</div>
      <div><b>Streak</b>: months in a row with at least one deal shared. It counts what you've done, never what you missed.</div>
      <div><b>Rating</b>: the chess-style rating of yes and no calls. Titles: Expert from 1400, Master from 1600, Grandmaster from 1800, once ranked.</div>
      <div><b>Hunt rating</b>: a chess-style rating for each hunt, moved once a season by its matches against other hunts. Everyone starts at 1200.</div>
      <div><b>Awards</b>: given when a season ends on December 31. Until then they show who leads. Honors only.</div>
      <div>Members appear here only to you and people in your hunts; hunt names show to every member. It never changes which deals anyone sees. No prizes and no money.</div>
    </div>`;
  tryRound($("#tryit")); holoTilt($("#view"));
  wireTour("stags", seq);
  live(() => router(), (ev) => ev.what === "members" || ev.what === "deal");
}

// One member's profile
async function viewMember(id) {
  const seq = renderSeq;
  const { member: m, deals, taste = { calls: 0, yes: 0, sectors: [], rounds: [] }, blocked } = await api("/api/members/" + id);
  if (seq !== renderSeq) return;
  const mine = m.id === state.me.id;
  // What they actually back, learned from every yes and no
  const backs = (rows) => rows.filter((r) => r.yes).map((r) => `${esc(r.name)} <span class="faint">${r.yes} of ${r.n}</span>`).join(" · ");
  // Shown once there is at least one call; an empty box says nothing
  const tastePanel = taste.calls ? `<div class="panel"><div class="ph"><h3>What ${mine ? "you" : esc(firstName(m.name))} back${mine ? "" : "s"}</h3></div><div class="pb pfacts">
    <div><div class="l">Says yes to</div><div>${taste.yes} of ${taste.calls} deals</div></div>
    ${backs(taste.sectors) ? `<div><div class="l">Said yes in</div><div>${backs(taste.sectors)}</div></div>` : ""}
    ${backs(taste.rounds) ? `<div><div class="l">Rounds</div><div>${backs(taste.rounds)}</div></div>` : ""}
    <div class="small faint">From every yes and no on other members' deals.</div></div></div>` : "";
  const links = [["LinkedIn", m.linkedin], ["X", m.twitter], ["Website", m.website]].filter(([, u]) => u);
  const stat = (l, v) => `<div class="pstat"><div class="n">${v}</div><div class="l">${l}</div></div>`;
  $("#view").innerHTML = `
    <div class="profilehead">
      ${avatar(m.name, m.id, "xl")}
      <div class="grow"><h1>${esc(m.name)}</h1>
        ${m.headline ? `<div class="headline">${esc(m.headline)}</div>` : ""}
        <div class="small muted">${[m.location, `Member since ${date(m.created_at)}`].filter(Boolean).map(esc).join(" · ")}</div>
        ${links.length ? `<div class="proflinks">${links.map(([l, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${l}</a>`).join("")}</div>` : ""}</div>
      ${mine ? '<a class="btn ghost sm" href="#/profile">Edit profile</a>' : `<div class="row" style="gap:8px">${m.email ? `<a class="btn ghost sm" href="mailto:${esc(m.email)}">Email</a>` : ""}<button class="btn ghost sm" type="button" id="blockbtn">${blocked ? "Unblock" : "Block"}</button></div>`}
    </div>
    ${mine ? "" : `<div class="small" style="margin:-6px 0 16px">${blocked ? `<span class="muted">You blocked ${esc(firstName(m.name))}. What they post doesn't show for you.</span> · ` : ""}${reportBtn("member", m.id, "", m.id, m.name)}</div>`}
    ${m.deals_posted || m.scores_on_others || m.pledges_locked || m.calls ? `<div class="pstats">
      ${stat("Deals brought", m.deals_posted)}
      ${stat("Made a call", m.scores_possible ? Math.min(100, Math.round((m.scores_on_others / m.scores_possible) * 100)) + "%" : "–")}
      ${stat("Pledges kept", m.pledges_locked ? `${m.pledges_kept} of ${m.pledges_locked}` : "–")}
      ${stat("Good calls", m.calls ? `${m.calls_right} of ${m.calls}` : "–")}
    </div>` : ""}
    <div class="two">
      <div class="stack-lg">
        ${m.bio ? `<div class="panel"><div class="pb prose" style="font-size:16px">${linkify(m.bio)}</div></div>` : mine ? `<div class="small muted">Add a short bio in <a href="#/profile">your profile</a>.</div>` : ""}
        <div class="panel"><div class="ph"><h3>Deals</h3></div><div class="list">${deals.length ? deals.map((d) => `<a href="#/deals/${d.id}"><span class="grow"><b>${esc(d.company)}</b> <span class="small muted">${esc(d.one_liner)}</span></span>${statusPill(d.status)}</a>`).join("") : '<div class="empty">No deals yet.</div>'}</div></div>
      </div>
      <div class="stack-lg">
        <div class="panel"><div class="pb pfacts">
          ${[["Check size", m.tier ? tierLabel(m.tier) : m.check_size], ["What they back", m.thesis], ["Involvement", INVOLVEMENT[m.involvement]], ["Brings", m.network], ["Spaces they back", m.focus]]
            .filter(([, v]) => v).map(([l, v]) => `<div><div class="l">${l}</div><div>${esc(v)}</div></div>`).join("") || '<div class="small muted">No details yet.</div>'}
        </div></div>
        ${tastePanel}
      </div>
    </div>`;
  $("#blockbtn")?.addEventListener("click", () => setBlock(m.id, m.name, !blocked));
  live(() => router(), (ev) => ev.what === "members");
}

// Report and block
// Anyone can report something posted here; an admin looks within 24 hours. Blocking someone
// hides what they post, for you only, and can be undone from their page.
const reportBtn = (kind, id, deal, who, name) =>
  `<button class="link small rep" type="button" data-report="${kind}" data-id="${esc(id)}" data-deal="${esc(deal)}" data-who="${esc(who)}" data-name="${esc(firstName(name))}">Report</button>`;

async function setBlock(id, name, on) {
  const first = firstName(name);
  if (on && !(await ask(`Block ${first}? What ${first} posts stops showing for you. ${first} isn't told, and you can unblock any time from this page.`, "Block"))) return;
  await api(`/api/members/${id}/${on ? "block" : "unblock"}`, {});
  toast(on ? `${first} is blocked.` : `${first} is unblocked.`);
  router();
}

document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-report]");
  if (!b) return;
  const { report: kind, id, deal, who, name } = b.dataset;
  const reason = await askText(`Report this to Stag Hunt? Tell us what's wrong (optional). An admin looks within 24 hours.`, "", "Report");
  if (reason === null) return;
  try { await api("/api/report", { kind, id, deal, reason }); } catch (err) { toast(err.message); return; }
  if (who && who !== state.me.id && (await ask(`Thanks, it's reported. Block ${name} too? What ${name} posts stops showing for you.`, "Block"))) {
    await api(`/api/members/${who}/block`, {}); toast(`${name} is blocked.`); router();
  } else toast("Thanks, it's reported.");
});

// Your record
async function viewHistory(_, seq) {
  const { joined, deals, group: g } = await api("/api/me/history");
  if (seq !== renderSeq) return;
  const pct = (a, b) => (b ? Math.round((a / b) * 100) + "%" : "–");
  const brought = deals.filter((d) => d.brought);
  const called = deals.filter((d) => d.my_yes !== null && !d.brought);
  const backed = deals.filter((d) => d.amount_cents);
  const known = called.filter((d) => d.outcome);
  const right = known.filter((d) => !!d.my_yes === goodOutcome(d.outcome));
  const invested = backed.reduce((t, d) => t + d.amount_cents, 0);
  const worth = backed.reduce((t, d) => t + (d.realized_cents || 0) + (d.paper_cents || 0), 0);
  const stat = (l, v, sub = "") => `<div class="pstat"><div class="n">${v}</div><div class="l">${l}${sub ? `<br><span class="faint">${sub}</span>` : ""}</div></div>`;

  // Month by month since you joined (last two years at most)
  const key = (s) => { const t = new Date(s * 1000); return t.getFullYear() * 12 + t.getMonth(); };
  const first = Math.min(...deals.map((d) => key(d.brought ? d.created_at : d.called_at || d.created_at)));
  const end = key(Date.now() / 1000), start = Math.min(end - 5, Math.max(key(joined), first, end - 23));   // six months at least, two years at most
  const months = Array.from({ length: end - start + 1 }, (_, i) => ({ k: start + i, brought: 0, calls: 0 }));
  const at = (s) => months[key(s) - start];
  brought.forEach((d) => at(d.created_at) && at(d.created_at).brought++);
  called.forEach((d) => at(d.called_at) && at(d.called_at).calls++);
  const top = Math.max(1, ...months.map((m) => Math.max(m.brought, m.calls)));
  const W = 640, H = 150, gw = W / months.length, bw = Math.min(14, gw / 3);
  const label = (k) => new Date(Math.floor(k / 12), k % 12, 1).toLocaleDateString(undefined, { month: "short" });
  const every = months.length > 12 ? 3 : 1;
  const chart = `<svg class="hchart" viewBox="0 0 ${W} ${H + 22}" role="img" aria-label="Deals brought and calls made each month">
    <line x1="0" x2="${W}" y1="${H}" y2="${H}" stroke="var(--line)"/>
    ${months.map((m, i) => {
      const x = i * gw + gw / 2, h = (n) => (n / top) * (H - 10);
      return `<g><title>${label(m.k)} ${Math.floor(m.k / 12)}: ${m.brought} brought, ${m.calls} calls</title>
        <rect x="${x - bw - 1}" y="${H - h(m.brought)}" width="${bw}" height="${h(m.brought)}" fill="var(--forest)" rx="1"/>
        <rect x="${x + 1}" y="${H - h(m.calls)}" width="${bw}" height="${h(m.calls)}" fill="var(--oak)" opacity=".75" rx="1"/>
        ${i % every === 0 ? `<text x="${x}" y="${H + 16}" text-anchor="middle">${label(m.k)}</text>` : ""}</g>`;
    }).join("")}</svg>
    <div class="hlegend small muted"><span><i style="background:var(--forest)"></i>Deals you brought</span><span><i style="background:var(--oak);opacity:.75"></i>Calls you made</span></div>`;

  // How your calls turned out, once the outcome is known
  const cell = (yes, good, l) => { const n = known.filter((d) => !!d.my_yes === yes && goodOutcome(d.outcome) === good).length; return `<div class="hcell ${yes === good ? "right" : ""}"><div class="n">${n}</div><div class="l">${l}</div></div>`; };
  const grid = known.length ? `<div class="hgrid">
      <div></div><div class="h">Went well</div><div class="h">Struggled</div>
      <div class="h">You said yes</div>${cell(true, true, "Spotted it")}${cell(true, false, "Missed the risk")}
      <div class="h">You said no</div>${cell(false, true, "Passed on a winner")}${cell(false, false, "Dodged it")}
    </div>` : '<div class="small muted">Fills in once deals you called have a known outcome.</div>';

  // You versus the group: same measures, side by side, with how many each rests on
  const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const p0 = (x) => (x === null || x === undefined ? "–" : Math.round(x * 100) + "%");
  const days = avg(called.map((d) => Math.max(0, (d.called_at - d.created_at) / 86400)));
  const shown = brought.filter((d) => d.yeses !== null && d.calls);
  const broughtKnown = brought.filter((d) => d.outcome);
  const vs = [
    ["Say yes", p0(avg(called.map((d) => d.my_yes))), p0(g.yes_rate), called.length, "calls"],
    ["Good calls", p0(avg(known.map((d) => +(!!d.my_yes === goodOutcome(d.outcome))))), p0(g.good_rate), known.length, "with an outcome"],
    ["Days to make a call", days === null ? "–" : days.toFixed(1), g.days == null ? "–" : g.days.toFixed(1), called.length, "calls"],
    ["Members say yes to your deals", p0(avg(shown.map((d) => d.yeses / d.calls))), p0(g.member_yes), shown.length, "deals"],
    ["Your deals that went well", p0(avg(broughtKnown.map((d) => +goodOutcome(d.outcome)))), p0(g.went_well), broughtKnown.length, "with an outcome"],
    ["Worth today, per dollar in", invested ? (worth / invested).toFixed(2) + "x" : "–", g.multiple ? g.multiple.toFixed(2) + "x" : "–", backed.length, "checks"],
  ];
  const vsPanel = `<table class="vs"><thead><tr><th></th><th class="num">You</th><th class="num">Group</th></tr></thead><tbody>${vs.map(([l, me, grp, n, unit]) =>
    `<tr><td>${l}<div class="small faint">${n ? `${n} ${n === 1 ? unit.replace(/s$/, "") : unit}${n < 5 ? ", too few to tell yet" : ""}` : "none yet"}</div></td><td class="num"><b>${me}</b></td><td class="num muted">${grp}</td></tr>`).join("")}</tbody></table>`;

  // Against the crowd: your call versus most other members on the same deal
  const crowd = called.filter((d) => d.calls >= 2 && d.yeses !== null && d.yeses * 2 !== d.calls)
    .map((d) => ({ ...d, against: !!d.my_yes !== d.yeses * 2 > d.calls }));
  const side = (list, label) => { const k = list.filter((d) => d.outcome), r = k.filter((d) => !!d.my_yes === goodOutcome(d.outcome));
    return `<div class="hcell"><div class="n">${list.length}</div><div class="l">${label}<br>${k.length ? `Right ${r.length} of ${k.length} with an outcome` : "No outcomes yet"}</div></div>`; };
  const crowdPanel = crowd.length ? `<div class="hpair">${side(crowd.filter((d) => !d.against), "With most members")}${side(crowd.filter((d) => d.against), "Against most members")}</div>
    <div class="small muted" style="margin-top:10px">The calls that count most are the ones you made alone and got right.</div>`
    : '<div class="small muted">Fills in once other members have called the same deals as you.</div>';

  // Where your judgment is best, sector by sector
  const bySector = {};
  for (const d of called) { const k = (d.sector || "Other").trim(); const t = (bySector[k.toLowerCase()] ||= { name: k, n: 0, yes: 0, known: 0, right: 0 });
    t.n++; t.yes += d.my_yes; if (d.outcome) { t.known++; t.right += +(!!d.my_yes === goodOutcome(d.outcome)); } }
  const sectors = Object.values(bySector).sort((a, b) => b.n - a.n).slice(0, 8);
  const sectorPanel = sectors.length ? `<table class="vs"><thead><tr><th>Space</th><th class="num">Calls</th><th class="num">Yes</th><th class="num">Good calls</th></tr></thead><tbody>${sectors.map((t) =>
    `<tr><td>${esc(t.name)}</td><td class="num">${t.n}</td><td class="num">${pct(t.yes, t.n)}</td><td class="num">${t.known ? `${t.right} of ${t.known}` : "–"}</td></tr>`).join("")}</tbody></table>`
    : '<div class="small muted">Fills in with your calls.</div>';

  const part = (d) => d.brought ? "Brought it" : d.my_yes === null ? "Backed it" : d.my_yes ? "Said yes" : "Said no";
  const members = (d) => !d.calls ? "–" : d.yeses === null ? `${d.calls} call${d.calls === 1 ? "" : "s"}` : `${d.yeses} yes of ${d.calls}`;
  const result = (d) => d.outcome ? `<span class="pill ${goodOutcome(d.outcome) ? "hit" : "pass"}">${OUTCOME[d.outcome]}</span>` : statusPill(d.status);
  const rows = (list) => list.length ? list.map((d) => `<tr>
      <td class="faint">${date(d.created_at)}</td>
      <td><a href="#/deals/${d.id}"><b>${esc(d.company)}</b></a>${d.sector ? ` <span class="small faint">${esc(d.sector)}</span>` : ""}<div class="mline small muted">${part(d)} · ${members(d)}</div>${d.my_why ? `<div class="hwhy small">${esc(d.my_why)}</div>` : ""}</td>
      <td>${part(d)}</td><td class="num">${members(d)}</td><td class="num">${d.amount_cents ? `${usd(d.amount_cents)}<div class="small faint">${(((d.realized_cents || 0) + (d.paper_cents || 0)) / d.amount_cents).toFixed(2)}x</div>` : "–"}</td><td>${result(d)}</td></tr>`).join("")
    : '<tr><td colspan="6" class="empty">Nothing here yet.</td></tr>';
  const tabs = [["all", "All", deals], ["brought", "Brought", brought], ["called", "Called", called], ["backed", "Backed", backed]];

  // Each analysis appears once there is something real behind it; until then it says what unlocks it
  const panels = [
    ["Month by month", deals.length, chart, "Starts with your first deal or call."],
    ["How your calls turned out", known.length, grid, "Opens when a deal you called has an outcome."],
    ["You and the group", called.length, vsPanel, "Opens after your first call on another member's deal."],
    ["With or against the crowd", crowd.length, crowdPanel, "Opens when other members have called the same deals as you."],
    ["Where your judgment is best", sectors.length, sectorPanel, "Opens after your first call."],
  ];
  const ready = panels.filter(([, n]) => n), waiting = panels.filter(([, n]) => !n);
  const waitingPanel = waiting.length ? `<div class="panel"><div class="ph"><h3>${ready.length ? "Still to come" : "What your record will show"}</h3></div><div class="pb"><ol class="hsoon">${waiting.map(([t, , , why]) =>
    `<li><b>${t}</b><span class="small muted">${why}</span></li>`).join("")}</ol></div></div>` : "";
  const welcome = `<div class="panel hstart"><div class="pb">
      <h2>Your record builds itself</h2>
      <p>Every deal you bring, call you make and check you write lands here.</p>
      <ol class="hsteps">
        <li><b>Bring a deal</b><span>A deal you can vouch for.</span></li>
        <li><b>Make your call</b><span>Yes or no on other members' deals, with one line on why.</span></li>
        <li><b>Look back</b><span>When an outcome is known, your record shows if you were right.</span></li>
      </ol>
      <div class="row"><a class="btn" href="#/deals/new">Share a deal</a><a class="btn ghost" href="#/deals">See deals</a></div>
    </div></div>`;

  $("#view").innerHTML = `
    <div class="pagehead"><div><h1>Your record</h1><div class="muted">${deals.length ? `Every deal you brought, called and backed since ${date(joined)}.` : "Everything you bring, call and back, in one place."} Only you see this.</div></div>
      <div class="row">${tourBtn("history")}${deals.length ? '<a class="btn ghost sm" href="/api/me/history.csv" download>Download for Excel</a><a class="btn ghost sm" href="/api/me/history" target="_blank" rel="noopener" title="The same data as JSON, for your own tools">JSON</a>' : ""}</div></div>
    ${deals.length ? `<div class="pstats hstats">
      ${stat("Deals brought", brought.length)}
      ${stat("Calls made", called.length, called.length ? `${pct(called.filter((d) => d.my_yes).length, called.length)} yes` : "")}
      ${stat("Good calls", known.length ? pct(right.length, known.length) : "–", known.length ? `${right.length} of ${known.length} with an outcome` : "")}
      ${stat("Invested", usd(invested), backed.length ? `${backed.length} check${backed.length === 1 ? "" : "s"}` : "")}
      ${stat("Worth today", invested ? usd(worth) : "–", invested ? `${(worth / invested).toFixed(2)}x` : "")}
    </div>` : welcome}
    <div class="hpanels">
      ${ready.map(([t, , body]) => `<div class="panel"><div class="ph"><h3>${t}</h3></div><div class="pb">${body}</div></div>`).join("")}
      ${waitingPanel}
    </div>
    ${deals.length ? `<div class="panel" style="margin-top:24px" id="everydeal"><div class="ph"><h3>Every deal</h3><div class="cfilter">${tabs.map(([k, l, list], i) => `<a href="#" data-ht="${k}" class="${i ? "" : "on"}">${l} ${list.length}</a>`).join("")}</div></div>
      <div class="pb" style="overflow-x:auto"><table class="mtable"><thead><tr><th>Date</th><th>Company</th><th>You</th><th>Members</th><th>Your check</th><th>Now</th></tr></thead><tbody id="hrows">${rows(deals)}</tbody></table></div></div>` : ""}
    ${deals.length ? `<div class="panel" style="margin-top:24px" id="sharetrack"></div>` : ""}
    <div class="panel" style="margin-top:24px" id="apikey"></div>`;
  $$("[data-ht]").forEach((a) => (a.onclick = (e) => {
    e.preventDefault();
    $$("[data-ht]").forEach((b) => b.classList.toggle("on", b === a));
    $("#hrows").innerHTML = rows(tabs.find(([k]) => k === a.dataset.ht)[2]);
  }));
  shareTrackPanel();
  apiKeyPanel();
  wireTour("history", seq);
  live(() => router(), (ev) => ev.what === "deal");
}

// Your record stays inside Stag Hunt: no link anyone can open. You can still download it and check it.
function shareTrackPanel() {
  const box = $("#sharetrack"); if (!box) return;
  box.innerHTML = `<div class="ph"><h3>Your record is sealed</h3></div><div class="pb stack">
    <div class="small muted">Your track record is shown only to signed-in members of Stag Hunt.</div>
    <div class="small muted">Every call you make is sealed into a chained record that nobody, Stag Hunt included, can change without it showing. <a href="/api/me/ledger" download>Download your record</a> and check it any time with the <a href="/verify-record.mjs" download>public checker</a> (run it with Node 18 or newer).</div>
  </div>`;
}

// A labeled box for a link, key or line of code. A personal key shows as dots (the key's own box has Show);
// Copy always copies the real thing. YOUR_KEY is marked so it's clear what to swap in.
const KEY_RE = /shk_[A-Za-z0-9_-]+/g;
function codeBox(label, value, extra = "") {
  const v = String(value), secret = /shk_[A-Za-z0-9_-]+/.test(v);
  const mark = (masked) => esc(v).replace(KEY_RE, (k) => `<span class="ck">${masked ? `shk_${"•".repeat(10)}${k.slice(-4)}` : k}</span>`)
    .replace(/YOUR_KEY/g, '<span class="ck slot">YOUR_KEY</span>');
  return `<div class="cbox"><div class="cbox-h"><span class="cbox-l">${label}</span><span class="cbox-a">${/^shk_[A-Za-z0-9_-]+$/.test(v) ? '<button class="cbtn" type="button" data-show aria-pressed="false">Show</button>' : ""}<button class="cbtn" type="button" data-copy="${esc(v)}">Copy</button></span></div>
    <code>${secret ? `<span class="m">${mark(true)}</span><span class="p">${mark(false)}</span>` : mark(false)}</code>${extra}</div>`;
}
function codeBoxes(box) {
  box.querySelectorAll(".cbox [data-copy]").forEach((b) => (b.onclick = async () => {
    try {
      await navigator.clipboard.writeText(b.dataset.copy);
      b.textContent = "Copied"; b.classList.add("done");
      setTimeout(() => { b.textContent = "Copy"; b.classList.remove("done"); }, 1600);
    } catch { toast("Select it and copy"); }
  }));
  box.querySelectorAll(".cbox [data-show]").forEach((b) => (b.onclick = () => {
    const open = b.closest(".cbox").classList.toggle("open");
    b.textContent = open ? "Hide" : "Show"; b.setAttribute("aria-pressed", String(open));
  }));
}

// A read-only key so your record flows into Excel, Google Sheets or your own tools
async function apiKeyPanel(fresh) {
  const box = $("#apikey"); if (!box) return;
  const { key } = fresh ? { key: null } : await api("/api/me/api-key");
  const base = location.origin + "/api/me/history";
  const k = fresh || "YOUR_KEY";
  box.innerHTML = `<div class="ph"><h3>Connect your own tools</h3><span class="small muted">Read-only. It can read this page and the deals you can see, nothing else.</span></div><div class="pb stack">
    ${fresh ? `<div class="notice"><b>Your new key.</b> Copy it now. It won't be shown again.${codeBox("<b>Personal key</b>", fresh)}</div>`
      : key ? `<div class="small muted">Key ending in <b>${esc(key.last4)}</b>, made ${date(key.created_at)}. ${key.last_used_at ? `Last used ${ago(key.last_used_at)}.` : "Not used yet."}</div>`
      : '<div class="small muted">Make a key to pull your record into a spreadsheet that updates itself.</div>'}
    ${fresh || key ? `${fresh ? "" : '<div class="small muted">Swap <span class="ck slot">YOUR_KEY</span> below for your key.</div>'}
      ${codeBox("<b>Google Sheets</b> · paste into a cell", `=IMPORTDATA("${base}.csv?key=${k}")`)}
      ${codeBox("<b>Excel</b> · Data, then From Web, and paste", `${base}.csv?key=${k}`, '<div class="small faint">Google Sheets refreshes about once an hour. In Excel, press Refresh to pull the latest.</div>')}
      ${codeBox("<b>Your own code</b>", `curl -H "Authorization: Bearer ${k}" ${base}`)}
      ${codeBox("<b>The deals you can see</b>", `curl -H "Authorization: Bearer ${k}" ${location.origin}/api/me/deals`)}` : ""}
    <div class="row"><button class="btn sm" type="button" id="keymake">${key || fresh ? "Make a new key" : "Make a key"}</button>${key || fresh ? '<button class="link small" type="button" id="keydel">Turn off</button>' : ""}</div>
    ${key || fresh ? '<div class="small faint">Anyone with the key can read your record and the deals you see, so keep it like a password. A new key turns the old one off.</div>' : ""}
  </div>`;
  codeBoxes(box);
  $("#keymake").onclick = async () => {
    if ((key || fresh) && !await ask("Make a new key? The old one stops working, so update anything that uses it.")) return;
    const r = await api("/api/me/api-key", {}); apiKeyPanel(r.key);
  };
  const del = $("#keydel");
  if (del) del.onclick = async () => { if (!(await ask("Turn off your key? Anything using it stops updating."))) return; await api("/api/me/api-key/delete", {}); apiKeyPanel(); };
}

// Hunts
// A hunt is a group that shares deals. One account can be in many.
async function viewHunts(_, seq) {
  // You see only the
  // people in your own hunts, and you add people by email. Nobody is put in a hunt by default.
  const { hunts, invites } = await api("/api/hunts");
  if (seq !== renderSeq) return;
  const people = (n) => `${n} member${n === 1 ? "" : "s"}`;
  let n = 0; const step = (t, d) => `<li><span class="mk num">${++n}</span><span class="grow"><b>${t}</b><span>${d}</span></span></li>`;
  $("#view").innerHTML = `
    <div class="pagehead"><div><h1>Hunts</h1><div class="small muted">A hunt is a small group you choose. A deal you share goes only to the hunt you pick.</div></div>${tourBtn("hunts")}</div>
    <div class="two">
      <div class="stack-lg">
        ${invites.length ? `<div class="panel"><div class="ph"><h3>Invites</h3></div><div class="list">${invites.map((i) => `
          <div style="display:block"><div class="row between"><b>${esc(i.name)}</b><span class="small faint">${people(i.members)} · from ${esc(i.invited_by)}</span></div>
            <div class="row" style="margin-top:8px"><button class="btn sm" data-join="${i.id}">Join</button><button class="btn ghost sm" data-decline="${i.id}">Decline</button></div></div>`).join("")}</div></div>` : ""}
        <div class="panel" id="yourhunts"><div class="ph"><h3>Your hunts</h3></div><div class="list">${hunts.length ? hunts.map((h) => `
          <a href="#/hunts/${h.id}"><span class="grow"><b>${esc(h.name)}</b> ${h.role === "lead" ? '<span class="pill">Lead</span>' : ""}</span>
            <span class="small faint">${people(h.members)} · ${h.deals} deal${h.deals === 1 ? "" : "s"}</span></a>`).join("")
          : emptyState("No hunts yet", "Start one with the people you already trade deals with, or accept an invite. Until you're in a hunt, nobody else sees the deals you bring.",
            `<button class="btn sm" type="button" id="gostart" style="margin-top:14px">Start a hunt</button>`)}</div></div>
      </div>
      <div class="stack-lg">
        <div class="panel" id="startpanel"><div class="ph"><h3>Start a hunt</h3></div><div class="pb">
          <form id="huntform"><label>Name</label><input name="name" required maxlength="60" placeholder="The Tuesday table">
            <button class="btn block" type="submit">Start the hunt</button><div class="msg err"></div></form>
          <p class="small muted" style="margin-top:12px">You lead it. You can be in as many hunts as you like.</p></div></div>
        <div class="panel" id="guidepanel"><div class="ph"><h3>How to start your own hunt</h3></div>
          <ol class="steps">
            ${step("Pick your people", "The investors you already trade deals with and trust. A hunt works best small.")}
            ${step("Name it", "Type a name above and start it. As the lead, you can rename it any time.")}
            ${step("Invite them by email", "Open the hunt and add their emails. Joining is their choice. Someone not on Stag Hunt yet finds the invite waiting when they sign up. Anyone in the hunt can invite.")}
            ${step("Share a deal", "On Share a deal, pick this hunt under Which hunt sees it? Only its members see the deal and get the email about it.")}
            ${step("Make your calls", "Each member says yes or no on their own. You see the others' calls only after you make yours.")}
          </ol>
          <p class="small faint" style="margin:0;padding:4px 18px 16px">Anyone can leave a hunt at any time. Their record and the deals they brought stay theirs.</p></div>
      </div>
    </div>`;
  const hf = $("#huntform");
  hf.addEventListener("submit", (e) => { e.preventDefault(); submitting(hf, async () => { const r = await api("/api/hunts", formData(hf)); location.hash = "#/hunts/" + r.id; }); });
  if ($("#gostart")) $("#gostart").onclick = () => { $("#startpanel").scrollIntoView({ behavior: "smooth", block: "center" }); hf.elements.name.focus({ preventScroll: true }); };
  // Say what went wrong, so Join never looks broken.
  const act = (sel, key, verb, done) => $$(sel).forEach((b) => (b.onclick = async () => {
    b.disabled = true;
    try { await api(`/api/hunts/${b.dataset[key]}/${verb}`, {}); toast(done); router(); }
    catch (e) { b.disabled = false; toast(e.message || "Something went wrong. Try again."); }
  }));
  act("[data-join]", "join", "join", "You're in");
  act("[data-decline]", "decline", "decline", "Invite declined");
  // The tour waits while an invite is open, so the invite is the first thing a new account sees
  wireTour("hunts", seq, !invites.length);
  live(router, (ev) => ev.what === "hunts");
}

// Data
function dataProgressHtml(deals, goal) {
  const n = Math.min(deals, goal), pct = Math.round((n / goal) * 100);
  return `<div class="dprog"><div class="dprog-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${goal}" aria-valuenow="${n}" aria-label="Real deals shared"><i style="width:${pct}%"></i></div>
    <p><b>${n} of ${goal}</b> real deals shared. Data opens at ${goal}.</p></div>`;
}
// A Data page in the side menu, open to people who bought Stag Hunt Data, with a preview for everyone else.
// Everyone who uses Data pays. Data isn't open yet (see /pricing/#data), so nobody gets real Data here yet:
// - paid their first month (data_locks, matched by sign-in email): an honest "not open yet" card with what they paid for;
// - everyone else: the same simulated dashboard as /pricing/ (public/pricing/hunt.js), labeled simulated, and a way to buy.
// Counts only. Never names, companies or dollar amounts. No promise here that the site doesn't already make.
async function viewData(_, seq) {
  const [{ lock }, prog] = await Promise.all([api("/api/data/me"), fetch("/api/data-progress").then((r) => r.json()).catch(() => null)]);
  if (seq !== renderSeq) return;
  const progress = prog ? dataProgressHtml(prog.deals, prog.goal) : "";
  const status = lock
    ? `<div class="panel datastatus paid"><div class="ph"><h3>You're in</h3><span class="pill prom">Opens soon</span></div><div class="pb">
        <p>You paid your first month of <b>${esc(lock.tier_name)}</b>${lock.paid_at ? ` on ${date(lock.paid_at)}` : ""}. You keep ${esc(lock.price || "")} a month as long as you stay subscribed.${lock.test ? ' <span class="faint small">(test payment)</span>' : ""}</p>
        ${progress}
        <p>Data isn't open yet, so there's nothing real to show you today. When it opens, it will be on this page. Monthly billing starts when Data opens. Until then you can get a full refund any time: email <a href="mailto:jonathan@staghunts.com">jonathan@staghunts.com</a>.</p>
      </div></div>`
    : `<div class="panel datastatus"><div class="ph"><h3>Not open yet</h3><span class="pill prom">Preview</span></div><div class="pb">
        ${progress}
        <p>Pay your first month today to keep today's price: $250 a month for an individual investor. Monthly billing starts when Data opens. Until then you can get a full refund any time.</p>
        <div class="row" style="margin-top:14px"><a class="btn" href="/pricing/#data">See the plans and keep today's price</a><a class="btn ghost" href="/terms/#data" target="_blank">Billing terms</a></div>
      </div></div>`;
  const sample = `<div class="panel datasample"><div class="ph"><h3>What Data will look like</h3><span class="pill">Simulated</span></div><div class="pb">
      <p class="datawarn"><b>Every number below is simulated.</b> No real deal, member or company is in it. Not investment advice.</p>
      <div id="dash" class="hd"></div></div></div>`;
  $("#view").innerHTML = `
    <div class="pagehead"><div><h1>Data</h1><div class="small muted">Where investors are putting their own money, across all of Stag Hunt. Counts only: no names, companies or dollar amounts.</div></div>${tourBtn("data")}</div>
    ${status}
    ${lock ? `<div class="row" style="margin:14px 0 18px"><button type="button" class="btn ghost sm" id="showsample">See the simulated preview</button></div><div id="samplebox" hidden>${sample}</div>` : sample}`;
  const mount = () => {
    if (window.shDashStop || !document.getElementById("dash")) return;
    if (!document.querySelector('link[href^="/pricing/dash.css"]')) {
      const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "/pricing/dash.css?v=2"; document.head.appendChild(l);
    }
    const sc = document.createElement("script"); sc.src = "/pricing/hunt.js?v=8"; sc.onload = () => sc.remove(); document.body.appendChild(sc);
  };
  if (lock) $("#showsample").onclick = (e) => { $("#samplebox").hidden = false; e.currentTarget.parentElement.remove(); mount(); };
  else mount();
  wireTour("data", seq);
}

// Page tours
// Every page gets a guided tour with no moving
// cursor, just a gold highlight. Each runs once on a page's first visit (localStorage sh_tour_<page>), can be skipped,
// and "Take the tour" replays it. Steps whose part isn't on the page right now are left out.
// "ph:Title" in a step means the panel whose heading reads Title.
const TOURS = {
  deals: [
    { at: "#view .pagehead h1", t: "Deals", d: "Every deal shared in your hunts lands here. Only the members of a deal's hunt ever see it." },
    { at: ".startcard", t: "Getting started", d: "A few steps before deals open for you. Each one ticks off as you finish it." },
    { at: "#dlist .filters", t: "Find what needs you", d: "Needs my call shows the deals waiting on your yes or no. The others sort deals by where they stand." },
    { at: "#dlist .dealcards, #dlist .tablewrap", t: "Each deal", d: "Open one to read it and make your call: would you invest, yes or no, with one line on why. You see the others' calls only after you make yours." },
    { at: "nav#nav a[href='#/deals/new'], .tabbar a[href='#/deals/new']", t: "Share a deal", d: "Bring a deal you've put your own money into. You pick which hunt sees it." },
  ],
  share: [
    { at: "#view .pagehead h1", t: "Share a deal", d: "Share only a deal you've invested in, or are investing in, with your own money. Your hunt sees what you backed and decides for itself." },
    { at: ".rec-cta", t: "Or let the founder pitch", d: "Rather not type? Send the founder a link and AI drafts the deal from their pitch. You check every answer." },
    { at: "ph:What's the company?", t: "The basics", d: "Type of deal changes the questions. Startup rounds ask about the founders. Other private deals skip them." },
    { at: "ph:Where is it today?", t: "The facts", d: "Who pays, the numbers so far, how they get customers. Get numbers where you can. \"None yet\" is a fine answer." },
    { at: "ph:What's the deal?", t: "The terms", d: "How much they're raising, the cap, and the smallest check they take. Members see the deal only if it fits their check size." },
    { at: ".huntpick, .whosees", t: "Who sees it", d: "Only the hunt you pick sees the deal. No hunt yet? Name one and add emails, and each person gets an invite." },
    { at: "#score", t: "Your call", d: "Your own yes or no, before anyone else's. It locks when you share." },
    { at: "ph:Our standard", t: "Our standard", d: "Two boxes to tick: the company doesn't make money from gambling, adult content or deceiving people, and you're investing your own money." },
  ],
  inbound: [
    { at: "#view .pagehead h1", t: "Founder applications", d: "Founders apply at staghunts.com/apply. The ones that fit your check size wait here." },
    { at: "#copyapply", t: "Copy the apply link", d: "Send it to any founder worth hearing from." },
    { at: "ph:Sent to you", t: "Sent to you", d: "Founders who applied through your firm link and chose to send it to you. Only you see these." },
    { at: ".ib-search", t: "Search", d: "Search by company, what they do, a space or a university." },
    { at: ".ib-filters", t: "Narrow it down", d: "Pick a stage, location, revenue and more. The toggles, like Technical founder or Has a deck, stack up." },
    { at: ".ib-folders", t: "Folders by space", d: "Applications are grouped by space. Open one to read it. If it fits, take the call, then share it as your deal with their answers filled in." },
  ],
  history: [
    { at: "#view .pagehead h1", t: "Your record", d: "Every deal you bring, call you make and check you log. Only you see it." },
    { at: ".hstats", t: "Your numbers", d: "Deals brought, calls made, how many calls were right once outcomes are known, and what you invested." },
    { at: ".hstart", t: "It builds itself", d: "Bring a deal or make a call and it starts filling in." },
    { at: ".hpanels", t: "What it shows", d: "Each part opens once there's something real behind it: month by month, you and the group, and where your judgment is best." },
    { at: "#everydeal", t: "Every deal", d: "Every deal you touched, with your part, the members' calls and how it's doing now. Filter by brought, called or backed." },
    { at: "#sharetrack", t: "Sealed", d: "Every call is sealed into a chained record that nobody can change without it showing. Download it and check it yourself." },
    { at: "#apikey", t: "Your own tools", d: "A personal key to pull your record into a spreadsheet or your own tools." },
  ],
  hunts: [
    { at: "#view .pagehead h1", t: "Welcome to Hunts", d: "A hunt is a small group of investors you choose. Deals move only inside hunts, never to everyone." },
    { at: "#yourhunts", t: "Your hunts", d: "The groups you started or joined. Click one to open it. A new account starts with none: nobody is put in a group for you, and you only see people who share a hunt with you." },
    { at: "#huntform input[name=name]", box: "#startpanel", t: "Start a hunt", d: "Type a name, like The Tuesday table, and press Start the hunt. You lead it, and you can rename it later." },
    { at: "#guidepanel", t: "Invite your people", d: "Open your hunt and invite people by email. Joining is each person's choice, and anyone can leave any time. These steps stay here for later." },
    { at: "nav#nav a[href='#/deals/new'], .tabbar a[href='#/deals/new']", t: "Share a deal", d: "Share only deals you've put your own money into. You pick which hunt sees it. No hunt yet? Name one and add emails right on the form." },
  ],
  hunt: [
    { at: "#view .pagehead h1", t: "Your hunt", d: "Everyone in this hunt, and the deals it shares. Only its members see them." },
    { at: "#view .tablewrap", t: "Members and their records", d: "Each member's deals brought, calls made and how their calls turned out. Open a name to see their page." },
    { at: "#invform", box: "ph:Invite someone", t: "Invite someone", d: "Add their email. Joining is their choice. Someone not on Stag Hunt yet gets an email to join." },
    { at: ".hunt-acts", t: "Leave or rename", d: "Anyone can leave any time, and their record stays theirs. The lead can rename the hunt." },
  ],
  profile: [
    { at: "#view .pagehead h1", t: "Your profile", d: "What people in your hunts see about you, and your settings." },
    { at: "ph:How you invest", t: "How you invest", d: "Your check size decides which deals and applications you see. What you back tells your hunt what to bring you." },
    { at: "ph:About you", t: "About you", d: "A photo, a few lines and the networks you bring. Only people who share a hunt with you see it." },
    { at: "ph:Sign-in and email", t: "Sign-in and email", d: "Face ID, which emails you get, and signing out." },
    { at: "#firmpanel", t: "Firm link", d: "For a firm or family office: your own apply link, so founders' applications come straight to you." },
  ],
  stags: [
    { at: ".slmast h1", t: "The Stag List", d: "The members who found great companies first. Every deal is sealed with the date it was shared, so nobody can claim a call after the fact." },
    { at: "#slhow", t: "Try a round", d: "Open this to play a quick round on a made-up deal and see how the game works." },
    { at: ".sltop, .sllist", t: "The list", d: "Ranked by the share of someone's deals that went well, not by how many they share. Only you and people in your hunts see who is on it." },
    { at: "ph:You", t: "You", d: "Where you stand: your sharing streak, your call rating and the plaques you can earn." },
    { at: "ph:Head to head", t: "Head to head", d: "When you and another member call a deal differently and the outcome is known, it shows here." },
    { at: ".repkey", t: "How it's scored", d: "What ranked, went well, plaques, streaks and ratings mean. Honors only: no prizes and no money." },
  ],
  record: [
    { at: "#view .pagehead h1", t: "Hear a founder's pitch", d: "The founder talks and AI drafts the deal. You check it, make your call and share it." },
    { at: "#linkform", box: "ph:Send the founder a link", t: "Send a link", d: "Make a link with their name. They pitch from their phone whenever suits them, and you get an email when it's in." },
    { at: "#recform, ph:Sitting with the founder?", box: "ph:Sitting with the founder?", t: "Record in person", d: "Put your phone on the table. Tell the founder first: recording without consent is illegal in many states." },
    { at: ".rec-terms", t: "How it works", d: "The audio is never saved, only you see the transcript, and AI can mishear, so check every answer." },
  ],
};
// The Data page (viewData).
TOURS.data = [
  { at: "#view .pagehead h1", t: "Data", d: "Where investors are putting their own money, across all of Stag Hunt. Counts only: never names, companies or dollar amounts." },
  { at: ".datastatus", t: "Not open yet", d: "Data isn't open yet. This card shows what you've paid for, or how to keep today's price." },
  { at: ".datasample .hd-types", t: "Pick a deal type", d: "Venture, private equity, real estate, private credit and more. Each has its own view." },
  { at: ".datasample .hd-ctl", t: "Move through the seasons", d: "Press play or drag the bar to see how things change season by season." },
  { at: ".datasample .ph", t: "Simulated for now", d: "Every number in this preview is made up, to show what Data will look like. Real counts come once Data opens." },
];
const TOUR_END = { at: "#view .tourbtn", t: "That's the tour", d: "Take it again any time with this button. Every page has one." };
const tourBtn = (name) => `<button type="button" class="btn ghost sm tourbtn" data-tour="${name}">Take the tour</button>`;
const tourKey = (name) => "sh_tour_" + name;
// Wires the page's "Take the tour" button and starts the tour on the first visit, once nothing else is open on top.
function wireTour(name, seq, auto = true) {
  $$("[data-tour]").forEach((b) => (b.onclick = () => startTour(b.dataset.tour)));
  let seen = true; try { seen = !!localStorage.getItem(tourKey(name)); } catch {}
  if (seen || !auto) return;
  let tries = 0;
  const wait = () => {
    if (seq !== renderSeq || ++tries > 40) return;
    if (document.querySelector(".tour, .sheetwrap, .terms-overlay, .rec-live, .app.menu")) return setTimeout(wait, 500);
    startTour(name);
  };
  setTimeout(wait, 450);
}

function startTour(name) {
  if (document.querySelector(".tour") || !TOURS[name]) return;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.hasAttribute("data-a11y-calm");
  const find = (q) => {
    for (let s of q.split(",")) {
      s = s.trim();
      const all = s.startsWith("ph:") ? $$(".panel").filter((p) => p.querySelector(":scope > .ph h3")?.textContent.trim() === s.slice(3)) : [...document.querySelectorAll(s)];
      const e = all.find((x) => x.offsetParent || getComputedStyle(x).position === "fixed");
      if (e && e.getBoundingClientRect().height > 0) return e;
    }
    return null;
  };
  // The "Take it again with this button" step shows only on the first tour someone sees
  let endSeen = false; try { endSeen = !!localStorage.getItem("sh_tour_end"); } catch {}
  const shown = TOURS[name].filter((s) => find(s.at));
  if (shown.length < 2) return;   // only the page title: nothing worth a tour on this page right now
  if (!endSeen && find(TOUR_END.at)) shown.push(TOUR_END);
  const o = document.createElement("div");
  o.className = "tour"; o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true"); o.setAttribute("aria-labelledby", "tour-t");
  o.innerHTML = `<div class="tour-spot"></div>
    <div class="tour-card out"><div class="tour-n small faint"></div><h3 id="tour-t"></h3><p></p>
      <div class="row between"><button type="button" class="link small" data-k="skip">Skip tour</button>
        <span class="row"><button type="button" class="btn ghost sm" data-k="back">Back</button><button type="button" class="btn sm" data-k="next">Next</button></span></div></div>`;
  (document.getElementById("app") || document.body).appendChild(o);   // inside #app, so its buttons get the app's look
  const spot = o.querySelector(".tour-spot"), card = o.querySelector(".tour-card");
  const PAD = 8, GAP = 14, M = 12;
  let i = 0, cur = null, anim = 0, frame = 0, done = false;

  // The room the page shows between the phone's top bar and tab bar
  const safe = () => {
    const bar = (q) => { const e = document.querySelector(q); if (!e || !e.offsetParent && getComputedStyle(e).position !== "fixed") return null; const r = e.getBoundingClientRect(); return r.height ? r : null; };
    const top = bar(".topbar"), tab = bar(".tabbar");
    return { top: (top && top.bottom > 0 ? top.bottom : 0) + M, bottom: (tab && tab.top < innerHeight ? tab.top : innerHeight) - M };
  };
  const pinned = (e) => { for (; e && e !== document.body; e = e.parentElement) { const p = getComputedStyle(e).position; if (p === "fixed" || p === "sticky") return true; } return false; };
  const boxEl = (s) => (s.box && find(s.box)) || find(s.at);
  // Where the lit box and the card go, for the box where it is on screen now
  const layout = (s) => {
    const e = boxEl(s); if (!e) return null;
    const b = e.getBoundingClientRect(), sf = safe(), vw = innerWidth, cw = card.offsetWidth, ch = card.offsetHeight;
    let r = { x: b.left - PAD, y: b.top - PAD, w: b.width + PAD * 2, h: b.height + PAD * 2 };
    // Small things in a side column (the menu): card beside them
    if (b.width < 320 && b.right + GAP + cw + M <= vw && pinned(e) && b.left < vw / 3) {
      return { r, c: { x: r.x + r.w + GAP, y: Math.max(sf.top, Math.min(sf.bottom - ch, r.y + r.h / 2 - ch / 2)) } };
    }
    // Card below the box, or above it. When neither fits, light only the part of the box that leaves room for the card.
    let y;
    if (r.y + r.h + GAP + ch <= sf.bottom) y = r.y + r.h + GAP;
    else if (r.y - GAP - ch >= sf.top) y = r.y - GAP - ch;
    else {
      const top = Math.max(r.y, sf.top - PAD), bot = r.y + r.h, cut = sf.bottom - ch - GAP;
      if (cut - top >= 56) { r = { ...r, y: top, h: cut - top }; y = cut + GAP; }
      else { const nt = Math.max(top, sf.top + ch + GAP); r = { ...r, y: nt, h: Math.max(40, Math.min(bot, sf.bottom + PAD) - nt) }; y = sf.top; }
    }
    let x = Math.max(M, Math.min(vw - cw - M, r.x));
    if (r.w > vw * 0.6 && vw > 720) x = Math.max(M, Math.min(vw - cw - M, r.x + r.w - cw)); // wide boxes: card at their right edge
    // Scrolled far from the box? The card stays on screen, so Next and Skip are always in reach.
    return { r, c: { x, y: Math.max(sf.top, Math.min(sf.bottom - ch, y)) } };
  };
  // How far to scroll so the box and its card both fit, or the box's top when they can't. 0 moves if they already fit.
  const scrollFor = (s) => {
    const e = boxEl(s); if (!e || pinned(e)) return scrollY;
    const b = e.getBoundingClientRect(), sf = safe(), ch = card.offsetHeight, room = sf.bottom - sf.top;
    const need = b.height + PAD * 2 + GAP + ch, max = document.documentElement.scrollHeight - innerHeight;
    if (b.top - PAD >= sf.top && b.bottom + PAD <= sf.bottom && (b.bottom + PAD + GAP + ch <= sf.bottom || b.top - PAD - GAP - ch >= sf.top)) return scrollY;
    const want = need <= room ? b.top - PAD - sf.top - (room - need) / 2 : b.top - PAD - sf.top;
    return Math.round(Math.max(0, Math.min(max, scrollY + want)));
  };
  const put = (r) => { spot.style.transform = `translate(${r.x}px,${r.y}px)`; spot.style.width = r.w + "px"; spot.style.height = r.h + "px"; cur = r; };
  const putCard = (c) => { card.style.transform = `translate(${Math.round(c.x)}px,${Math.round(c.y)}px)`; };
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const fill = (s) => {
    card.querySelector(".tour-n").textContent = `${i + 1} of ${shown.length}`;
    card.querySelector("h3").textContent = s.t; card.querySelector("p").textContent = s.d;
    card.querySelector("[data-k=back]").hidden = i === 0;
    card.querySelector("[data-k=next]").textContent = i === shown.length - 1 ? "Done" : "Next";
  };
  const land = () => { spot.classList.remove("land"); void spot.offsetWidth; spot.classList.add("land"); };

  // One step to the next: the card fades out, the page and the lit box glide together, the card fades back in beside it.
  const show = () => {
    const s = shown[i], first = !cur, my = ++anim;
    card.classList.add("out");
    const swap = () => { fill(s); card.querySelector("[data-k=next]").focus({ preventScroll: true }); };
    const t1 = performance.now();
    const go = () => {
      if (my !== anim || done) return;
      // The new words go in only once the card is fully faded out, even on a slow phone
      if (!first && !calm && +getComputedStyle(card).opacity > 0.02 && performance.now() - t1 < 400) { frame = requestAnimationFrame(go); return; }
      const fromY = scrollY, from = cur;
      swap();
      // Work out where everything ends up: jump there and back in one go (no paint between), then glide
      let toY = scrollFor(s), F;
      if (toY !== fromY) { scrollTo({ top: toY, behavior: "instant" }); toY = scrollY; F = layout(s); scrollTo({ top: fromY, behavior: "instant" }); } else F = layout(s);
      if (!F) return;
      const dist = Math.abs(toY - fromY) + (from ? Math.hypot(F.r.x - from.x, F.r.y + toY - fromY - from.y) / 2 : 0);
      const D = calm ? 0 : first ? (toY !== fromY ? 420 : 0) : Math.max(340, Math.min(640, 320 + dist * 0.3)), t0 = performance.now();
      let set = fromY; const vw0 = innerWidth, vh0 = innerHeight;
      const finish = () => { const L = layout(s) || F; put(L.r); putCard(L.c); card.classList.remove("out"); if (!first && !calm) land(); anim = 0; };
      const tick = (now) => {
        if (my !== anim || done) return;
        // The person scrolled, or the screen turned, mid-glide: stop steering and settle where things are now
        if (Math.abs(scrollY - set) > 2) return finish();
        if (innerWidth !== vw0 || innerHeight !== vh0) { scrollTo({ top: scrollFor(s), behavior: "instant" }); return finish(); }
        const t = D ? Math.min(1, (now - t0) / D) : 1, k = ease(t), sy = fromY + (toY - fromY) * k;
        if (toY !== fromY) { scrollTo({ top: sy, behavior: "instant" }); set = scrollY; }
        const to = { ...F.r, y: F.r.y + (toY - sy) };   // the end box, carried along with the page as it scrolls
        if (t < 1) { put(from ? { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, w: from.w + (to.w - from.w) * k, h: from.h + (to.h - from.h) * k } : to); frame = requestAnimationFrame(tick); return; }
        finish();
      };
      frame = requestAnimationFrame(tick);
    };
    // Let the old words fade before the new ones go in (none to fade on the first step)
    if (first || calm) go(); else setTimeout(go, 120);
  };
  // Scrolling or turning the phone: everything stays glued to the page, no easing
  const follow = () => { if (anim || done) return; const L = layout(shown[i]); if (L) { put(L.r); putCard(L.c); } };
  // Turning the phone or resizing the window can push the part off screen: bring it back once the size settles
  let rsT;
  const resized = () => { follow(); clearTimeout(rsT); rsT = setTimeout(() => { if (anim || done) return; const y = scrollFor(shown[i]); if (Math.abs(y - scrollY) > 2) { scrollTo({ top: y, behavior: "instant" }); follow(); } }, 180); };
  const end = () => {
    if (done) return; done = true; cancelAnimationFrame(frame);
    try { localStorage.setItem(tourKey(name), "1"); if (shown.includes(TOUR_END)) localStorage.setItem("sh_tour_end", "1"); } catch {}
    removeEventListener("resize", resized); removeEventListener("scroll", follow, true); removeEventListener("keydown", keys); removeEventListener("hashchange", end);
    o.classList.add("bye"); setTimeout(() => o.remove(), calm ? 0 : 200);
  };
  const step = (d) => { if (i + d >= shown.length) return end(); if (i + d < 0) return; i += d; show(); };
  const keys = (e) => { if (e.key === "Escape") end(); else if (e.key === "ArrowRight") step(1); else if (e.key === "ArrowLeft") step(-1); };
  o.addEventListener("click", (e) => { const k = e.target.closest("[data-k]")?.dataset.k; if (k === "skip") end(); else if (k === "next") step(1); else if (k === "back") step(-1); });
  addEventListener("resize", resized); addEventListener("scroll", follow, true); addEventListener("keydown", keys); addEventListener("hashchange", end);
  show();
}

async function viewHunt(id, seq) {
  const [{ hunt, members, invites }, { members: rec }] = await Promise.all([api("/api/hunts/" + id), api("/api/members")]);
  if (seq !== undefined && seq !== renderSeq) return;
  const byId = new Map(rec.map((r) => [r.id, r]));
  const rows = members.map((m) => ({ deals_posted: 0, ...byId.get(m.id), id: m.id, name: m.name, headline: m.headline, lead: m.role === "lead" }));
  const lead = hunt.role === "lead";
  $("#view").innerHTML = `
    <div class="pagehead"><div><h1>${esc(hunt.name)}</h1><div class="small muted"><a href="#/hunts">Hunts</a> · ${members.length} member${members.length === 1 ? "" : "s"} · <a href="#/deals?hunt=${hunt.id}">${hunt.deals} deal${hunt.deals === 1 ? "" : "s"}</a></div></div>
      <div class="row">${tourBtn("hunt")}<span class="row hunt-acts">${lead ? '<button class="btn ghost sm" id="rename">Rename</button>' : ""}<button class="btn ghost sm" id="leave">Leave</button></span></div></div>
    ${recordTable(rows)}
    <div class="two" style="margin-top:22px">
      <div class="panel"><div class="ph"><h3>Invite someone</h3></div><div class="pb">
        <form id="invform"><label>Their email</label><input name="email" type="email" required placeholder="name@example.com">
          <button class="btn block" type="submit">Invite</button><div class="msg err"></div></form>
        <p class="small" style="margin-top:12px">Joining is their choice. Anyone in the hunt can invite.</p>
        ${invites.length ? `<div class="who" style="margin-top:12px">${invites.map((i) => `<div class="w row between"><span>${esc(i.name || i.email)}${i.name ? "" : ' <i class="faint">not on Stag Hunt yet</i>'}</span>
          <span class="row">${i.name ? "" : `<button class="link small" data-resend="${esc(i.email)}">Send again</button>`}<button class="link small" data-uninvite="${esc(i.email)}">Remove</button></span></div>`).join("")}</div>` : ""}</div></div>
    </div>`;
  const inv = $("#invform");
  inv.addEventListener("submit", (e) => { e.preventDefault(); submitting(inv, async () => {
    const r = await api(`/api/hunts/${id}/invite`, formData(inv));
    toast(r.member ? "Invite sent"
      : r.emailed ? "Invite sent. They aren't on Stag Hunt yet, so we emailed them a link to join."
      : "They aren't on Stag Hunt yet. The invite email didn't go through, so try again in a minute."); router(); }); });
  $$("[data-uninvite]").forEach((b) => (b.onclick = async () => { await api(`/api/hunts/${id}/uninvite`, { email: b.dataset.uninvite }); router(); }));
  $$("[data-resend]").forEach((b) => (b.onclick = async () => { b.disabled = true;
    try { const r = await api(`/api/hunts/${id}/invite`, { email: b.dataset.resend }); toast(r.emailed ? "Sent again" : "That didn't go through. Try again in a minute."); }
    catch (err) { toast(err.message || "That didn't go through."); b.disabled = false; } }));
  if (lead) $("#rename").onclick = async () => { const name = await askText("Hunt name", hunt.name); if (name && name.trim()) { await api("/api/hunts/" + id, { name }); router(); } };
  $("#leave").onclick = async () => {
    if (!(await ask(`Leave ${hunt.name}? Your record and the deals you brought stay yours.`))) return;
    await api(`/api/hunts/${id}/leave`, {}); toast("You left the hunt"); location.hash = "#/hunts"; };
  $$("tr.rowlink").forEach((tr) => tr.addEventListener("click", (e) => { if (!e.target.closest("a")) location.hash = tr.dataset.go; }));
  wireTour("hunt", seq ?? renderSeq);
  live(router, (ev) => ev.what === "hunts" || ev.what === "members" || ev.type === "deal_posted");
}

// Admin
// Payments from Stripe (GET /api/admin/payments). Read only; refunds and cancelling stay in Stripe.
const PAY_CSS = `<style>
.pay .tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
@media (max-width:900px){.pay .tiles{grid-template-columns:repeat(2,1fr)}}
.pay .tile{border:1px solid var(--line);border-radius:10px;padding:12px 14px;background:var(--bg)}
.pay .tile .k{font:600 11px/1.2 var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--gold-ink)}
.pay .tile .v{font:500 26px/1.15 var(--serif,Georgia,serif);color:var(--fg);margin-top:6px}
.pay .tile .s{font-size:13px;color:var(--muted);margin-top:2px}
.pay h4{font:600 11px/1.2 var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--gold-ink);margin:26px 0 10px}
.pay .tw{overflow-x:auto;-webkit-overflow-scrolling:touch}
.pay table{width:100%;border-collapse:collapse;font-size:14px}
.pay th{font:600 11px/1.2 var(--mono);letter-spacing:.06em;text-transform:uppercase;color:var(--muted);text-align:right;padding:8px 10px;border-bottom:1px solid var(--line);white-space:nowrap}
.pay td{text-align:right;padding:9px 10px;border-bottom:1px solid var(--line);white-space:nowrap}
.pay th:first-child,.pay td:first-child,.pay .l{text-align:left}
.pay tr:last-child td{border-bottom:0}
.pay .bars{display:flex;align-items:flex-end;gap:6px;height:120px;padding:0 2px;border-bottom:1px solid var(--line)}
.pay .bar{flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:100%;min-width:0}
.pay .bar i{display:block;width:100%;max-width:34px;background:var(--gold-line);border-radius:3px 3px 0 0;min-height:1px}
.pay .bar.now i{background:var(--accent)}
.pay .bar b{font:500 11px/1 var(--mono);color:var(--muted);margin-bottom:4px;white-space:nowrap}
.pay .bx{display:flex;gap:6px;padding:4px 2px 0}.pay .bx span{flex:1;text-align:center;font:11px/1.2 var(--mono);color:var(--faint);min-width:0;overflow:hidden}
.pay .st{font:600 11px/1 var(--mono);letter-spacing:.06em;text-transform:uppercase;padding:4px 7px;border-radius:99px;background:var(--sunk);color:var(--muted)}
.pay .st.ok{background:var(--hit-soft);color:var(--hit)} .pay .st.bad{background:var(--pass-soft);color:var(--pass)} .pay .st.warn{background:var(--prom-soft);color:var(--prom)}
.pay .pwho{max-width:260px;overflow:hidden;text-overflow:ellipsis}
.pay .sub2{display:block;font-size:13px;color:var(--faint)}
@media (max-width:600px){.pay .bx span:nth-child(odd){visibility:hidden}.pay .bar b{display:none}}
</style>`;
const cents = (c) => { c = c || 0; const neg = c < 0; c = Math.abs(c); const s = "$" + (c % 100 ? (c / 100).toFixed(2) : String(c / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ","); return neg ? "−" + s : s; };
const dshort = (t) => (t ? new Date(t * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "–");
const wkLabel = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
const per = (i) => ({ month: "/mo", year: "/yr", week: "/wk", day: "/day" }[i] || "");
const SUB_STATUS = { active: ["Active", "ok"], trialing: ["Trial", "ok"], past_due: ["Past due", "warn"], unpaid: ["Unpaid", "bad"], canceled: ["Ended", ""], incomplete: ["Incomplete", "warn"], incomplete_expired: ["Never paid", ""], paused: ["Paused", ""] };
function payStatus(p) {
  if (p.status === "failed") return ['Failed', "bad"];
  if (p.status === "pending") return ["Pending", "warn"];
  if (p.refunded && p.refunded >= p.amount) return ["Refunded", ""];
  if (p.refunded) return ["Part refunded", "warn"];
  return ["Paid", "ok"];
}
function paymentsPanel(pay) {
  const head = (extra = "") => `<div class="ph"><h3>Payments</h3><div class="row" style="gap:12px">${extra}<a class="small" href="https://dashboard.stripe.com/payments" target="_blank" rel="noopener">Open Stripe ↗</a></div></div>`;
  if (!pay || !pay.connected) {
    const why = !pay ? "Couldn't load payments. Reload to try again."
      : pay.reason === "bad_key" ? "Stripe turned down the saved key. Make a new read-only key and save it again."
      : pay.reason === "missing_permission" ? "The Stripe key is missing a permission. Give it Read on Charges, Customers, Invoices, Products, Prices, Subscriptions and Balance."
      : pay.reason === "stripe_error" ? "Stripe didn't answer just now. Reload to try again."
      : "Connect Stripe to see payments here.";
    return `<div class="panel pay">${head()}<div class="pb"><p>${esc(why)}</p>
      ${!pay || pay.reason === "stripe_error" ? "" : `<p class="small muted" style="margin-top:8px">In Stripe: Developers → API keys → Create restricted key. Set Read on Charges, Customers, Invoices, Products, Prices, Subscriptions and Balance, nothing else. Then save it in Cloudflare as the secret <b>STRIPE_SECRET_KEY</b> on the stag-hunt Worker.</p>`}
    </div></div>`;
  }
  const t = pay.totals, s = pay.subscriptions;
  const tile = (k, v, sub) => `<div class="tile"><div class="k">${k}</div><div class="v">${v}</div>${sub ? `<div class="s">${sub}</div>` : ""}</div>`;
  const detail = (x) => `${x.count} payment${x.count === 1 ? "" : "s"}${x.refunds ? ` · ${cents(x.refunds)} refunded` : ""}`;
  const max = Math.max(1, ...pay.weeks.map((w) => w.gross - w.refunds));
  const bars = `<div class="bars">${pay.weeks.map((w) => { const v = w.gross - w.refunds;
      return `<div class="bar ${w.week === pay.this_week ? "now" : ""}" title="Week of ${wkLabel(w.week)}: ${cents(v)} from ${w.count} payment${w.count === 1 ? "" : "s"}"><b>${v ? cents(v) : ""}</b><i style="height:${Math.round((v / max) * 92)}%"></i></div>`; }).join("")}</div>
    <div class="bx">${pay.weeks.map((w) => `<span>${wkLabel(w.week)}</span>`).join("")}</div>`;
  const weekRows = pay.weeks.slice().reverse().map((w) => `<tr><td>${w.week === pay.this_week ? "This week" : "Week of " + wkLabel(w.week)}</td><td>${w.count}</td><td>${cents(w.gross)}</td><td>${w.refunds ? cents(w.refunds) : "–"}</td><td>${w.fees ? cents(w.fees) : "–"}</td><td><b>${cents(w.net)}</b></td><td>${w.new_subs || "–"}</td><td>${w.ended_subs || "–"}</td></tr>`).join("");
  const prodRows = pay.products.map((p) => `<tr><td class="l">${esc(p.product)}</td><td>${p.active}</td><td>${p.mrr ? cents(p.mrr) : "–"}</td><td>${p.ending || "–"}</td><td>${p.ended || "–"}</td><td>${cents(p.revenue)}</td></tr>`).join("");
  const subRows = s.list.map((x) => { const [lab, cls] = SUB_STATUS[x.status] || [x.status, ""];
    const when = x.status === "canceled" ? `Ended ${dshort(x.ends)}` : x.cancel_at_period_end ? `Ends ${dshort(x.ends)}` : x.renews ? `Renews ${dshort(x.renews)}` : "–";
    return `<tr data-q="${esc(((x.email || "") + " " + (x.name || "") + " " + x.product).toLowerCase())}"><td class="l pwho">${esc(x.name || x.email || "No email")}${x.name && x.email ? `<span class="sub2">${esc(x.email)}</span>` : ""}</td>
      <td class="l">${esc(x.product)}</td><td>${cents(x.amount)}${per(x.interval)}</td><td><span class="st ${x.cancel_at_period_end && x.status === "active" ? "warn" : cls}">${x.cancel_at_period_end && x.status === "active" ? "Canceling" : lab}</span></td>
      <td>${dshort(x.started)}</td><td>${when}</td><td><a class="small" href="https://dashboard.stripe.com/${pay.test_mode ? "test/" : ""}subscriptions/${encodeURIComponent(x.id)}" target="_blank" rel="noopener">Stripe ↗</a></td></tr>`; }).join("");
  const payRows = pay.payments.map((p) => { const [lab, cls] = payStatus(p);
    return `<tr data-q="${esc(((p.email || "") + " " + (p.name || "") + " " + p.product).toLowerCase())}"><td class="l">${dshort(p.t)}</td><td class="l pwho">${esc(p.name || p.email || "No email")}${p.name && p.email ? `<span class="sub2">${esc(p.email)}</span>` : ""}</td>
      <td class="l">${esc(p.product)}${p.failure ? `<span class="sub2">${esc(p.failure)}</span>` : ""}</td><td>${cents(p.amount)}</td><td>${p.refunded ? cents(p.refunded) : "–"}</td><td>${p.fee ? cents(p.fee) : "–"}</td>
      <td><span class="st ${cls}">${lab}</span></td><td><a class="small" href="https://dashboard.stripe.com/${pay.test_mode ? "test/" : ""}payments/${encodeURIComponent(p.id)}" target="_blank" rel="noopener">Stripe ↗</a></td></tr>`; }).join("");
  return `${PAY_CSS}<div class="panel pay">${head(pay.test_mode ? '<span class="pill">Test mode</span>' : "")}<div class="pb">
    <div class="tiles">
      ${tile("This week", cents(t.this_week.gross - t.this_week.refunds), detail(t.this_week))}
      ${tile("Last week", cents(t.last_week.gross - t.last_week.refunds), detail(t.last_week))}
      ${tile("This month", cents(t.this_month.gross - t.this_month.refunds), detail(t.this_month))}
      ${tile("All time", cents(t.all_time.gross - t.all_time.refunds), `${cents(t.all_time.net)} after fees · ${pay.customers} paying ${pay.customers === 1 ? "person" : "people"}`)}
      ${tile("Monthly recurring", cents(s.mrr), `${cents(s.arr)} a year`)}
      ${tile("Subscribers", s.active, `${s.new_this_week} new, ${s.ended_this_week} ended this week${s.ending ? ` · ${s.ending} canceling` : ""}`)}
      ${pay.balance ? tile("Stripe balance", cents(pay.balance.available), `${cents(pay.balance.pending)} on the way`) : ""}
      ${tile("Failed payments", pay.failed.count, `${pay.failed.this_week} this week${s.past_due ? ` · ${s.past_due} past due` : ""}`)}
    </div>
    <h4>Each week, after refunds</h4>${bars}
    <div class="tw" style="margin-top:14px"><table><thead><tr><th>Week</th><th>Payments</th><th>Gross</th><th>Refunds</th><th>Stripe fees</th><th>Net</th><th>New subs</th><th>Ended</th></tr></thead><tbody>${weekRows}</tbody></table></div>
    <h4>By plan</h4>
    ${prodRows ? `<div class="tw"><table><thead><tr><th>Plan</th><th>Active</th><th>A month</th><th>Canceling</th><th>Ended</th><th>Earned, all time</th></tr></thead><tbody>${prodRows}</tbody></table></div>` : '<div class="small muted">No plans sold yet.</div>'}
    <div class="row between" style="margin:26px 0 10px"><h4 style="margin:0">Subscriptions <span class="faint">${s.list.length}</span></h4><input id="paysearch" type="search" placeholder="Search name, email or plan" class="msearch" style="max-width:260px"></div>
    ${subRows ? `<div class="tw"><table id="paysubs"><thead><tr><th>Who</th><th class="l">Plan</th><th>Price</th><th>Status</th><th>Started</th><th>Next</th><th></th></tr></thead><tbody>${subRows}</tbody></table></div>` : '<div class="small muted">No subscriptions yet.</div>'}
    <h4>Recent payments <span class="faint">${pay.payments.length}</span></h4>
    ${payRows ? `<div class="tw"><table id="paylist"><thead><tr><th>Date</th><th class="l">Who</th><th class="l">For</th><th>Amount</th><th>Refunded</th><th>Fee</th><th>Status</th><th></th></tr></thead><tbody>${payRows}</tbody></table></div>` : '<div class="small muted">No payments yet.</div>'}
    <p class="small faint" style="margin-top:14px">Straight from Stripe each time this page opens. Weeks run Monday to Sunday, Eastern time. Monthly recurring counts a yearly plan as a twelfth of its price. Refund or cancel in Stripe.${pay.truncated ? " Showing the newest 1,000 payments." : ""}</p>
  </div></div>`;
}
function wirePayments() {
  const box = $("#paysearch"); if (!box) return;
  box.oninput = () => { const q = box.value.trim().toLowerCase();
    $$("#paysubs tbody tr, #paylist tbody tr").forEach((r) => { r.hidden = !!q && !r.dataset.q.includes(q); }); };
}

async function viewAdmin(_, seq) {
  if (state.me.role !== "admin") throw new Error("Admins only.");
  const [{ members }, pt, pay, fl, dl] = await Promise.all([api("/api/members"), api("/api/admin/price-test").catch(() => ({ prices: [] })), api("/api/admin/payments").catch(() => null), api("/api/admin/firms").catch(() => ({ firms: [] })), api("/api/admin/data-locks").catch(() => ({ locks: [] }))]);
  if (seq !== renderSeq) return;
  // Stag Hunt Data price test. Each /data visitor sees one price at random; reservations are free and take no money.
  // One price for everyone, $250 on Pricing, since Dec 10. The 50 and 100 rows are from the earlier test.
  const pct = (x) => (x == null ? "–" : (100 * x).toFixed(1) + "%"), usd = (x) => (x == null ? "–" : "$" + x.toFixed(2));
  const pricing = `<div class="panel"><div class="ph"><h3>Stag Hunt Data pricing</h3></div><div class="pb">
      ${pt.prices.length ? `<table style="width:100%;border-collapse:collapse"><thead><tr class="small muted"><th style="text-align:left">Price a month</th><th style="text-align:right">Visitors</th><th style="text-align:right">Reserved</th><th style="text-align:right">Rate</th><th style="text-align:right">$ per visitor</th></tr></thead><tbody>
        ${pt.prices.map((r) => `<tr><td>$${r.price}</td><td style="text-align:right">${r.views}</td><td style="text-align:right">${r.reservations}</td><td style="text-align:right">${pct(r.reserve_rate)}</td><td style="text-align:right">${usd(r.dollars_per_view)}</td></tr>`).join("")}</tbody></table>`
        : '<div class="small muted">No visitors yet.</div>'}
      <p class="small faint" style="margin-top:10px">Individual investor plan only. Since Dec 10 everyone sees $250; the 50 and 100 rows are from earlier. "Reserved" counts free reservations, which ended Dec 14.</p>
      <h4 style="margin:22px 0 8px">First months paid <span class="faint">${dl.locks.filter((l) => !l.refunded_at).length}</span></h4>
      ${dl.locks.length ? `<div class="tw"><table style="width:100%;border-collapse:collapse"><thead><tr class="small muted"><th style="text-align:left">Date</th><th style="text-align:left">Who</th><th style="text-align:left">Plan</th><th style="text-align:right">Paid</th><th style="text-align:right">Status</th></tr></thead><tbody>
        ${dl.locks.map((l) => `<tr><td>${esc(new Date(l.created_at * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }))}</td><td>${esc(l.email)}</td><td>${esc(l.tier_name)}</td><td style="text-align:right">$${(l.amount / 100).toLocaleString("en-US")}</td><td style="text-align:right">${l.refunded_at ? "Refunded" : "Paid"}${l.livemode ? "" : ' <span class="pill">Test</span>'}</td></tr>`).join("")}</tbody></table></div>`
        : '<div class="small muted">Nobody has paid yet.</div>'}
      <p class="small faint" style="margin-top:10px">Pay today to keep today's price: the first month is charged now, monthly billing starts when Data opens, full refund any time before then. Refund in Stripe.</p>
    </div></div>`;
  $("#view").innerHTML = `
    <div class="pagehead"><div><h1>Manage members</h1></div></div>
    ${paymentsPanel(pay)}
    ${pricing}
    <div class="panel"><div class="ph"><h3>Firm links</h3></div><div class="pb stack">
      ${fl.firms.length ? fl.firms.map((f) => `<div class="setrow"><span><b>${esc(f.name)}</b> <span class="small faint">staghunts.com/f/${esc(f.slug)} · ${esc(f.owner_name || "")} ${esc(f.owner_email || "")} · ${f.sent} sent · ${f.month} of ${f.limit || "no limit"} this month${f.webhook_host ? " · webhook " + esc(f.webhook_host) : ""}</span></span>
        <button class="link small" type="button" data-firmlimit="${esc(f.user_id)}" data-cur="${f.monthly_limit ?? ""}">Monthly limit</button>
        <button class="link small" type="button" data-firm="${esc(f.user_id)}" data-act="${f.approved_at ? "revoke" : "approve"}">${f.approved_at ? "Turn off" : "Approve"}</button></div>`).join("")
        : '<div class="small muted">No firm links yet.</div>'}
      <div class="small faint">Approve only after checking the person really works at that firm.</div>
    </div></div>
    <div class="panel cohortpanel"><div class="pb">
      <div class="ctitle">Open to everyone</div>
      <div class="small muted" style="margin-top:4px">Anyone can make an account. Check sizes decide who sees which deal, and hunts are how members group themselves. Removing someone signs them out everywhere and keeps them out; their past deals and calls stay.</div>
    </div></div>
    <div class="adminhead row between">
      <h3>Members <span class="faint small">${members.length}</span></h3>
      <div class="row" style="gap:10px"><input id="msearch" type="search" placeholder="Search name or email" class="msearch"></div>
    </div>
    <div class="mlist">
      <div class="mhead"><span>Member</span><span>Role</span><span></span></div>
      ${members.map((m) => `<div class="mrow" data-q="${esc((m.name + " " + m.email).toLowerCase())}">
        <div class="mwho">${avatar(m.name, m.id)}<div><div class="co">${esc(m.name)}</div><div class="sub">${esc(m.email)}</div><div class="sub faint">Joined ${date(m.created_at)}</div></div></div>
        <div>${m.role === "admin" ? '<span class="pill">Admin</span>' : '<span class="small">Member</span>'}</div>
        <div class="macts2">${m.id === state.me.id ? '<span class="faint small">You</span>' : `
          <button class="link small danger-link" data-remove="${m.id}" data-name="${esc(m.name)}">Remove</button>`}</div>
      </div>`).join("")}
      <div class="empty" id="mnone" hidden>No one matches that search.</div>
    </div>`;
  wirePayments();
  $$("[data-firmlimit]").forEach((b) => (b.onclick = async () => {
    const v = await askText("Applications a month for this firm. Empty = free plan (25), 0 = no limit.", b.dataset.cur || "");
    if (v === null) return;
    try { await api(`/api/admin/firms/${b.dataset.firmlimit}/limit`, { limit: v.trim() === "" ? null : Number(v) }); toast("Limit saved"); router(); } catch (e) { toast(e.message); }
  }));
  $$("[data-firm]").forEach((b) => (b.onclick = async () => { await api(`/api/admin/firms/${b.dataset.firm}/${b.dataset.act}`, {}); toast(b.dataset.act === "approve" ? "Approved" : "Turned off"); router(); }));
  $("#msearch").oninput = (e) => { const q = e.target.value.trim().toLowerCase(); let n = 0;
    $$(".mrow").forEach((r) => { const hit = !q || r.dataset.q.includes(q); r.hidden = !hit; n += hit; }); $("#mnone").hidden = n > 0; };
  $$("[data-remove]").forEach((b) => (b.onclick = async () => { if (await ask(`Remove ${b.dataset.name} from Stag Hunt? They'll be signed out immediately.`)) await api("/api/admin/members/" + b.dataset.remove, { status: "removed" }); }));
  live(async () => { await loadPhotos(); router(); }, (ev) => ev.what === "members");
}

// Profile
async function viewProfile() {
  const welcome = query().get("welcome"), me = state.me;
  const field = (name, label, val, attrs = "", hint = "") => `<div><label for="pf-${name}">${label}</label><input id="pf-${name}" name="${name}" value="${esc(val || "")}" ${attrs}>${hint ? `<div class="hint">${hint}</div>` : ""}</div>`;
  $("#view").innerHTML = `
    <div class="pagehead"><div><h1>${welcome ? "Tell the group who you are" : "Your profile"}</h1></div><div class="row">${welcome ? "" : `<a class="small" href="#/members/${esc(me.id)}">View my profile →</a>`}${tourBtn("profile")}</div></div>
    <form id="pform" class="stack-lg" style="max-width:720px">
      <div class="panel"><div class="ph"><h3>How you invest</h3></div><div class="pb pgrid">
        <div class="span2"><label for="pf-tier">Check size ($)</label><input id="pf-tier" name="tier" inputmode="decimal" maxlength="20" placeholder="Any amount, like 25,000" value="${money(me.tier)}">
          <div class="hint">Any amount. You'll see deals that take a check this size or smaller.</div></div>
        <div class="span2"><label for="pf-thesis">What you back</label><textarea id="pf-thesis" name="thesis" maxlength="400" rows="2" style="min-height:0" placeholder="e.g. Hardware companies that make factories cheaper to run. I pass on consumer apps.">${esc(me.thesis)}</textarea></div>
        <div class="span2">${field("focus", "Spaces you back", me.focus, 'maxlength="200" placeholder="Fintech, climate, developer tools"')}</div>
        ${pick("investor_type", "What kind of investor are you?", INVESTOR_TYPES, me.investor_type, { req: false, empty: "Choose (optional)", id: "pf-investor_type" })}
        <div><label for="pf-years_investing">Years investing <span class="faint">(optional)</span></label><input id="pf-years_investing" name="years_investing" inputmode="numeric" maxlength="2" placeholder="3" value="${me.years_investing ?? ""}"></div>
        <div class="span2"><label>How involved you like to be</label><div class="yesno three">${Object.entries(INVOLVEMENT).map(([k, l]) => `<label><input type="radio" name="involvement" value="${k}" ${me.involvement === k ? "checked" : ""}><span>${l}</span></label>`).join("")}</div></div>
      </div></div>
      <div class="panel"><div class="ph"><h3>About you</h3></div><div class="pb">
        <div class="photoedit">
          <span id="ph-preview">${avatar(me.name, me.id, "xl")}</span>
          <div class="row" style="gap:14px"><label class="link small" style="margin:0;cursor:pointer">${me.photo_at ? "Change photo" : "Add a photo"}<input type="file" id="ph-file" accept="image/*" hidden></label>
            ${me.photo_at ? '<button class="link small faint" type="button" id="ph-remove">Remove</button>' : ""}</div>
        </div>
        <div class="pgrid">
        ${field("name", "Name", me.name, 'required maxlength="80"')}
        ${field("headline", "Headline", me.headline, 'maxlength="120" placeholder="Founder, Acme · ex-Stripe"')}
        <div class="span2">${field("location", "Based in", me.location, 'maxlength="80" placeholder="Boston"')}</div>
        <div class="span2"><label for="pf-bio">About you</label><textarea id="pf-bio" name="bio" maxlength="1000" placeholder="A few lines: what you've built, what you know well, what you'd love to see.">${esc(me.bio)}</textarea></div>
        <div class="span2"><label for="pf-network">Networks you bring</label><textarea id="pf-network" name="network" maxlength="500" placeholder="Stanford CS, ex-Stripe, Boston biotech founders…" rows="2" style="min-height:0">${esc(me.network)}</textarea></div>
        ${field("linkedin", "LinkedIn", me.linkedin, 'maxlength="300" placeholder="linkedin.com/in/you" inputmode="url"')}
        ${field("twitter", "X", me.twitter, 'maxlength="120" placeholder="@you"')}
        <div class="span2">${field("website", "Website", me.website, 'maxlength="300" placeholder="you.com" inputmode="url"')}</div>
        </div>
      </div></div>
      <div class="row"><button class="btn" type="submit">${welcome ? "Save and continue" : "Save"}</button></div>
      <div class="msg err"></div>
    </form>
    <div class="panel settings" style="max-width:720px;margin-top:28px"><div class="ph"><h3>Sign-in and email</h3></div><div class="pb">
      <div class="setrow"><span>${Passkey.supported ? `Sign in with ${Passkey.name}` : "Face ID / Touch ID"}</span><span id="pklist" class="small"></span>${Passkey.supported ? '<button class="link small" id="pkadd" hidden>Turn on for this device</button>' : ""}</div>
      <label class="check"><input type="checkbox" id="n-deals" ${me.notify_deals ? "checked" : ""}> Email me new deals</label>
      <label class="check"><input type="checkbox" id="n-digest" ${me.notify_digest ? "checked" : ""}> Weekly digest on Mondays</label>
      <div class="setrow"><span class="small faint">See both emails as members get them</span><span class="row"><button class="link small" type="button" id="testmail">Send me a test</button><button class="link small" type="button" id="samplemail" title="A Monday digest filled with made-up numbers, to see every section">Send a sample</button></span></div>
      ${me.demo ? "" : `<div class="setrow"><span class="small faint">Investor statement: ${me.accredited == null ? "not made yet" : me.accredited === "none" ? "not accredited" : "accredited"}</span><button class="link small" type="button" data-statement>${me.accredited == null ? "Make it" : "Update"}</button></div>`}
      <div class="setrow"><span class="small faint">${esc(me.email)}</span><button class="link small" type="button" id="logout">Sign out</button></div>
      <div class="setrow"><span class="small faint">Questions, a problem, or something to report?</span><span class="row"><a class="link small" href="/contact/">Contact support</a><a class="link small" href="/terms/">Terms</a></span></div>
      <div class="setrow"><span class="small faint">Delete your account and everything in it</span><button class="link small" type="button" id="delacct">Delete account</button></div>
    </div></div>
    ${me.demo ? "" : '<div class="panel settings" style="max-width:720px;margin-top:28px" id="firmpanel"></div>'}`;
  firmPanel();

  // photo: resize to a 320px square JPEG in the browser, then upload
  $("#ph-file").onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
      const side = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement("canvas"); c.width = c.height = 320;
      c.getContext("2d").drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 320, 320);
      const r = await api("/api/me/photo", { photo: c.toDataURL("image/jpeg", 0.86) });
      me.photo_at = r.photo_at; state.photos = { ...(state.photos || {}), [me.id]: r.photo_at }; toast("Photo updated"); viewProfile();
    } catch (err) { toast(err.message || "That photo didn't work. Try another."); }
  };
  $("#ph-remove")?.addEventListener("click", async () => { await api("/api/me/photo", { remove: true }); me.photo_at = null; delete state.photos[me.id]; toast("Photo removed"); viewProfile(); });

  const saveN = async () => {
    const body = { notify_deals: $("#n-deals").checked, notify_digest: $("#n-digest").checked };
    await api("/api/me/notifications", body); Object.assign(me, body); toast("Email settings saved");
  };
  $("#n-deals").onchange = saveN; $("#n-digest").onchange = saveN;
  $("#samplemail").onclick = async (e) => {
    e.target.disabled = true;
    try { const r = await api("/api/me/test-email", { sample: true }); toast(`Sent a sample digest to ${r.to}`); }
    catch (err) { toast(err.message || "The sample didn't send."); }
    finally { setTimeout(() => (e.target.disabled = false), 30000); }
  };
  $("#testmail").onclick = async (e) => {
    e.target.disabled = true;
    try { const r = await api("/api/me/test-email", {}); toast(`Sent two test emails to ${r.to}`); }
    catch (err) { toast(err.message || "The test email didn't send."); }
    finally { setTimeout(() => (e.target.disabled = false), 30000); }
  };
  const loadPk = async () => {
    const { passkeys } = await api("/api/passkeys");
    if (!$("#pklist")) return;   // the page changed while it loaded
    $("#pklist").innerHTML = passkeys.length ? passkeys.map((k) => `<span class="pk">${esc(k.name || "Device")} <button class="link small faint" data-pkdel="${k.id}" title="Turn off for ${esc(k.name || "this device")}" aria-label="Turn off for ${esc(k.name || "this device")}">×</button></span>`).join("") : '<span class="faint">Off</span>';
    $$("[data-pkdel]").forEach((b) => (b.onclick = async () => { if (await ask(`Turn off ${b.title.replace("Turn off for ", "")} sign-in? You can still sign in by email.`)) { await api(`/api/passkeys/${b.dataset.pkdel}/delete`, {}); loadPk(); } }));
    // Offer it for this device unless this device already has one
    if ($("#pkadd")) $("#pkadd").hidden = Passkey.here() && passkeys.length > 0;
  };
  loadPk();
  $("#pkadd")?.addEventListener("click", async () => { try { await Passkey.setUp(); toast(`Done. Next time, sign in with ${Passkey.name}.`); loadPk(); } catch (e) { toast(e.message); } });
  const pf = $("#pform");
  pf.addEventListener("submit", (e) => { e.preventDefault(); submitting(pf, async () => {
    const r = await api("/api/me", formData(pf));
    Object.assign(state.me, r.user); renderMe(); toast("Profile saved");
    if (welcome) location.hash = "#/";
  }); });
  $("#logout").onclick = async () => { await api("/api/auth/logout", {}); location.replace("/"); };
  $("#delacct").onclick = async () => {
    if (!(await ask("Delete your Stag Hunt account now? Your profile, calls, investments, notes and sign-ins are deleted right away, and this can't be undone. Deals you brought stay for your hunt, shown as from a former member."))) return;
    await api("/api/me/delete", {}); toast("Your account is deleted."); setTimeout(() => location.replace("/"), 900);
  };  wireTour("profile", renderSeq);

}

// Firm link
// A fund or family office gets its own apply link. Founders who tick the box are sent to the firm's webhook
// (any CRM, through Zapier or Make) and by email. It works once an admin has approved it.
async function firmPanel() {
  const box = $("#firmpanel"); if (!box) return;
  const { firm, sample } = await api("/api/me/firm");
  if (!box.isConnected) return;   // the page changed while it loaded
  box.innerHTML = `<div class="ph"><h3>Firm link</h3><span class="small muted">For investment firms · <a href="/pricing/">Plans</a></span></div><div class="pb stack">
    <div class="small muted">Founders apply through your own link. Those who tick the box to send it to you go straight into your CRM through a webhook, and to your inbox. Nothing else is sent: no member deals, and nothing the founder didn't type.</div>
    ${firm ? codeBox(`<b>Your firm link</b> · <span class="cstat ${firm.approved ? "on" : ""}">${firm.approved ? "Live" : "Waiting for approval"}</span>`, firm.link,
      `<div class="small muted">${firm.approved ? "" : "We check you work at the firm, so nobody can pose as one. Usually within a day."}${firm.last_sent_at ? ` Last sent ${ago(firm.last_sent_at)}.` : ""}</div>
      ${firm.limit > 0 ? `<div class="small${firm.used >= firm.limit ? "" : " muted"}"><b>${firm.used} of ${firm.limit}</b> applications this month${firm.limit === 25 ? " on the free plan" : ""}. ${firm.used >= firm.limit ? `Full until ${esc(firm.reopens)}: founders are asked to apply to all members instead. <a href="/pricing/#setup">Move to Growth</a> for more.` : "The count starts over on the 1st."}</div>` : ""}`) : ""}
    ${firm && firm.webhook_host ? `<div class="cbox"><div class="cbox-h"><span class="cbox-l"><b>Webhook</b> · saved and hidden${firm.last_status ? ` · last result: ${esc(firm.last_status)}` : ""}</span></div><code>https://${esc(firm.webhook_host)}/<span class="ck">${"•".repeat(10)}</span></code></div>` : ""}
    <form id="firmform" class="pgrid">
      <div><label for="fl-name">Firm name</label><input id="fl-name" name="name" maxlength="80" required value="${esc(firm ? firm.name : "")}" placeholder="Acme Ventures"></div>
      <div><label for="fl-slug">Link</label><input id="fl-slug" name="slug" maxlength="40" value="${esc(firm ? firm.slug : "")}" placeholder="acme-ventures"><div class="hint">staghunts.com/f/<span id="fl-show">${esc(firm ? firm.slug : "your-firm")}</span></div></div>
      <div class="span2"><label>What you invest in</label><div class="row" style="flex-wrap:wrap;gap:6px 16px">${[["startup", "Startups"], ["Private equity", "Private equity"], ["Real estate", "Real estate"], ["Private credit", "Private credit"], ["Other", "Funds and other"]].map(([v, l]) => `<label class="check"><input type="checkbox" name="fl-kind" value="${v}" ${firm && firm.deal_types && firm.deal_types.includes(v) ? "checked" : ""}>${l}</label>`).join("")}</div><div class="hint">The AI interviewer on your link asks only about these. Tick one and it skips "what are you raising for?". None ticked means any private raise.</div></div>
      <div class="span2"><label for="fl-hook">Webhook address <span class="faint">(optional)</span></label><input id="fl-hook" name="webhook_url" maxlength="500" inputmode="url" placeholder="${firm && firm.webhook_host ? "Paste a new address to replace the saved one" : "https://hooks.zapier.com/hooks/catch/…"}">
        <div class="hint">In Zapier or Make, start with "Catch hook" (Webhooks), paste its address here, then add a step that creates a contact or deal in your CRM: Affinity, HubSpot, Salesforce, Attio, or a Google Sheet. Save, then press Send a test: we send the example below, marked <code>"test": true</code>.</div>
        ${sample ? `<details class="hookdemo" style="margin-top:10px"><summary class="small">See what we send</summary><div class="small muted" style="margin:8px 0 6px">One POST per founder, as JSON. Empty answers come as <code>null</code>. This is a made-up founder.</div><pre style="max-height:320px;overflow:auto;font-size:12px;line-height:1.45;padding:12px;border:1px solid var(--line);border-radius:10px;background:var(--panel);white-space:pre-wrap;word-break:break-word">${esc(JSON.stringify(sample, null, 2))}</pre><button class="link small" type="button" id="fl-copy">Copy example</button></details>` : ""}</div>
      <div class="row span2"><button class="btn sm" type="submit">${firm ? "Save" : "Make my link"}</button>${firm && firm.webhook_host ? '<button class="link small" type="button" id="fl-test">Send a test</button><button class="link small faint" type="button" id="fl-unhook">Remove webhook</button>' : ""}${firm ? '<button class="link small faint" type="button" id="fl-del">Turn off link</button>' : ""}</div>
    </form>
  </div>`;
  codeBoxes(box);
  $("#fl-slug").oninput = (e) => ($("#fl-show").textContent = e.target.value.trim().toLowerCase() || "your-firm");
  $("#firmform").onsubmit = async (e) => {
    e.preventDefault();
    const hook = $("#fl-hook").value.trim();
    try { await api("/api/me/firm", { name: $("#fl-name").value, slug: $("#fl-slug").value, webhook_url: hook || "keep", deal_types: [...document.querySelectorAll('input[name="fl-kind"]:checked')].map((x) => x.value) }); toast("Firm link saved"); firmPanel(); }
    catch (err) { toast(err.message); }
  };
  $("#fl-copy")?.addEventListener("click", async () => { try { await navigator.clipboard.writeText(JSON.stringify(sample, null, 2)); toast("Example copied"); } catch { toast("Couldn't copy. Select the text instead."); } });
  $("#fl-test")?.addEventListener("click", async (e) => {
    e.target.disabled = true;
    try { const r = await api("/api/me/firm/test", {}); toast(r.ok ? "Test sent. Check your Zap or scenario." : `The webhook ${r.status}.`); firmPanel(); }
    catch (err) { toast(err.message); e.target.disabled = false; }
  });
  $("#fl-unhook")?.addEventListener("click", async () => { if (!(await ask("Remove the webhook? Founders will still reach you by email."))) return; await api("/api/me/firm", { name: firm.name, slug: firm.slug, webhook_url: "" }); firmPanel(); });
  $("#fl-del")?.addEventListener("click", async () => { if (!(await ask("Turn off your firm link? Founders who open it will just see the normal form."))) return; await api("/api/me/firm/delete", {}); firmPanel(); });
}

// Text boxes: fit to their text, and voice dictation
// Every text box grows to show all its text (up to its max-height), so nothing is hidden or cut off
function fitArea(t) {
  if (!t || t.tagName !== "TEXTAREA" || t.classList.contains("nofit") || !t.offsetParent) return;
  const max = parseFloat(getComputedStyle(t).maxHeight) || Infinity;
  t.style.height = "auto";
  const h = t.scrollHeight + (t.offsetHeight - t.clientHeight);
  t.style.height = Math.min(h, max) + "px";
  t.style.overflowY = h > max ? "auto" : "hidden";
}
function fitAll() { document.querySelectorAll("#view textarea").forEach(fitArea); }
document.addEventListener("input", (e) => fitArea(e.target));
window.addEventListener("resize", () => { clearTimeout(fitAll._t); fitAll._t = setTimeout(fitAll, 120); });
document.fonts && document.fonts.ready.then(fitAll);
document.addEventListener("toggle", fitAll, true);   // textareas inside <details> that just opened
{ let t; new MutationObserver(() => { clearTimeout(t); t = setTimeout(fitAll, 60); }).observe(document.getElementById("view"), { childList: true, subtree: true }); }

(function dictation() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  // no mic where speech-to-text isn't available, or inside the iPhone app: the app can't use the web
  // speech service, and the iPhone keyboard already has its own dictation key
  if (!SR || /StagHuntApp/.test(navigator.userAgent)) return;
  const MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
  let active = null;
  function start(field, btn) {
    if (active) { const was = active.btn; active.rec.stop(); if (was === btn) return; }
    const rec = new SR();
    rec.lang = navigator.language || "en-US"; rec.continuous = true; rec.interimResults = true;
    const base = field.value; let finalText = "";
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText += t; else interim += t;
      }
      const spoken = (finalText + interim).replace(/\s+/g, " ").trim();
      const said = spoken ? spoken.charAt(0).toUpperCase() + spoken.slice(1) : "";
      field.value = (base.trim() ? base.replace(/\s*$/, " ") : "") + said;
      field.dispatchEvent(new Event("input", { bubbles: true }));
    };
    rec.onerror = (e) => { if (e.error === "not-allowed" || e.error === "service-not-allowed") toast("Dictation is blocked. Allow the microphone for staghunts.com, or use the mic key on your keyboard."); };
    rec.onend = () => { btn.classList.remove("on"); btn.setAttribute("aria-label", "Dictate"); if (active && active.rec === rec) active = null; };
    try { rec.start(); } catch { return; }
    active = { rec, btn };
    btn.classList.add("on"); btn.setAttribute("aria-label", "Stop dictating");
    field.focus();
  }
  function enhance(root) {
    root.querySelectorAll('textarea, input:not([type]), input[type="text"], input[type="search"]').forEach((field) => {
      if (field.dataset.dict || field.closest(".dict")) return;
      field.dataset.dict = "1";
      const wrap = document.createElement("span");
      wrap.className = "dict" + (field.tagName === "TEXTAREA" ? " area" : "");
      // the wrapper takes the field's place in any grid/flex layout, so the field keeps its full width
      const cs = getComputedStyle(field);
      if (cs.gridColumnStart !== "auto" || cs.gridColumnEnd !== "auto") wrap.style.gridColumn = `${cs.gridColumnStart} / ${cs.gridColumnEnd}`;
      if (cs.flexGrow !== "0") wrap.style.flex = `${cs.flexGrow} ${cs.flexShrink} ${cs.flexBasis}`;
      field.parentNode.insertBefore(wrap, field); wrap.appendChild(field);
      const btn = document.createElement("button");
      btn.type = "button"; btn.className = "micbtn"; btn.innerHTML = MIC; btn.setAttribute("aria-label", "Dictate"); btn.title = "Dictate with your voice";
      btn.addEventListener("mousedown", (e) => e.preventDefault());   // keep focus in the field
      btn.addEventListener("click", () => start(field, btn));
      wrap.appendChild(btn);
    });
  }
  let t;
  new MutationObserver(() => { clearTimeout(t); t = setTimeout(() => enhance(document.getElementById("view")), 60); })
    .observe(document.getElementById("view"), { childList: true, subtree: true });
  addEventListener("hashchange", () => { if (active) active.rec.stop(); });
})();

// Phones: behave like an app, not a web page
(function phone() {
  const root = document.documentElement;
  const inApp = /StagHuntApp/.test(navigator.userAgent);
  if (inApp) root.classList.add("inapp");
  // While the keyboard is up, the tab bar and the Yes/No bar step aside so the field has the room
  const typing = (el) => el && el.matches && el.matches('textarea, input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]):not([type=button]):not([type=submit])');
  const touch = matchMedia("(hover: none) and (pointer: coarse)");
  let t;
  addEventListener("focusin", (e) => { if (touch.matches && typing(e.target)) { clearTimeout(t); root.classList.add("kb"); } });
  addEventListener("focusout", () => { clearTimeout(t); t = setTimeout(() => { if (!typing(document.activeElement)) root.classList.remove("kb"); }, 120); });
  // Files (your record, the Excel sheet): the iPhone app can't "download", so hand the file to the share sheet instead
  document.addEventListener("click", async (e) => {
    const a = e.target.closest && e.target.closest("a[download]");
    if (!a || !inApp || !navigator.canShare) return;
    e.preventDefault();
    try {
      const res = await fetch(a.href, { credentials: "same-origin" });
      if (!res.ok) throw new Error("Couldn't get the file. Try again.");
      const blob = await res.blob();
      const named = /filename="?([^";]+)/.exec(res.headers.get("content-disposition") || "");
      const name = (named && named[1]) || a.getAttribute("download") || a.pathname.split("/").pop() || "stag-hunt";
      const file = new File([blob], name, { type: blob.type || "application/octet-stream" });
      if (!navigator.canShare({ files: [file] })) throw new Error("Open staghunts.com in Safari to save this file.");
      await navigator.share({ files: [file] });
    } catch (err) { if (err.name !== "AbortError") toast(err.message); }
  });
})();

// Custom dropdowns (native menus can't be styled)
(function customSelects() {
  function closeAll(except) { document.querySelectorAll(".cs.open").forEach((w) => w !== except && w._close && w._close()); }
  function build(sel) {
    if (sel.dataset.cs) return;
    sel.dataset.cs = "1";
    const wrap = document.createElement("span");
    wrap.className = "cs" + (sel.id === "status" || sel.style.width === "auto" ? " inline" : "");
    sel.parentNode.insertBefore(wrap, sel); wrap.appendChild(sel);
    sel.classList.add("cs-native"); sel.tabIndex = -1; sel.setAttribute("aria-hidden", "true");
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "cs-btn"; btn.setAttribute("aria-haspopup", "listbox"); btn.setAttribute("aria-expanded", "false");
    if (sel.getAttribute("aria-label")) btn.setAttribute("aria-label", sel.getAttribute("aria-label"));
    else if (sel.id && document.querySelector(`label[for="${sel.id}"]`)) document.querySelector(`label[for="${sel.id}"]`).htmlFor = "";
    const menu = document.createElement("div");
    menu.className = "cs-menu"; menu.setAttribute("role", "listbox"); menu.hidden = true;
    wrap.append(btn, menu);
    const sync = () => { btn.textContent = sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].text : ""; };
    let focusIdx = 0;
    const paint = () => menu.querySelectorAll(".cs-opt").forEach((el, i) => el.classList.toggle("kb", i === focusIdx));
    const choose = (i) => { sel.selectedIndex = i; sync(); close(); btn.focus(); sel.dispatchEvent(new Event("change", { bubbles: true })); };
    const open = () => {
      closeAll(wrap);
      menu.innerHTML = [...sel.options].map((o, i) => `<div role="option" class="cs-opt${i === sel.selectedIndex ? " on" : ""}" data-i="${i}" aria-selected="${i === sel.selectedIndex}">${esc(o.text)}</div>`).join("");
      menu.querySelectorAll(".cs-opt").forEach((el) => { el.onclick = () => choose(+el.dataset.i); el.onmouseenter = () => { focusIdx = +el.dataset.i; paint(); }; });
      focusIdx = Math.max(0, sel.selectedIndex); paint();
      menu.hidden = false; wrap.classList.add("open"); btn.setAttribute("aria-expanded", "true");
    };
    const close = () => { menu.hidden = true; wrap.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); };
    btn.addEventListener("click", (e) => { e.stopPropagation(); menu.hidden ? open() : close(); });
    btn.addEventListener("keydown", (e) => {
      const n = sel.options.length;
      if (["ArrowDown", "ArrowUp"].includes(e.key)) { e.preventDefault(); if (menu.hidden) open(); else { focusIdx = (focusIdx + (e.key === "ArrowDown" ? 1 : n - 1)) % n; paint(); } }
      else if ((e.key === "Enter" || e.key === " ") && !menu.hidden) { e.preventDefault(); choose(focusIdx); }
      else if (e.key === "Escape" || e.key === "Tab") close();
    });
    sel.addEventListener("change", sync);
    wrap._close = close;
    sync();
  }
  document.addEventListener("click", (e) => { if (!e.target.closest(".cs")) closeAll(); });
  let t;
  new MutationObserver(() => { clearTimeout(t); t = setTimeout(() => document.querySelectorAll("#view select").forEach(build), 40); })
    .observe(document.getElementById("view"), { childList: true, subtree: true });
})();

// Help
// Short answers for investors who forget a step and don't want the video. "Show me" opens the page
// and points at the thing to click. Every answer restates what the app does; no promises.
const HELP = [
  { q: "What is the Stag List?", a: "A ranking of members by the deals they shared first. Every deal is sealed with the date it was shared. When a company you shared first reaches a valuation at a priced round or a sale after you shared it, you earn a plaque. It goes by valuation, not revenue: $10 million, a Hare; $50 million, a Fox; $100 million, a Boar; $1 billion, a Unicorn; $10 billion, a Black Swan; $100 billion, a White Stag. Each is given once and kept for good. People are ranked by the share of their deals that went well, once 10 have a known outcome. It also shows this season's standings, hunt against hunt, and your head-to-head record. Only you and people in your hunts see it.", go: "#/stags", at: "#view h1", btn: "Show me the Stag List" },
  { q: "Why can't I see any deals?", a: "Deals show to members who have made an investor statement saying they're accredited. New accounts see deals 30 days after the statement. You only see deals whose smallest check is at or below your check size, and only deals shared in a hunt you're in.", go: "#/profile", at: "[data-statement]", btn: "Show me my statement" },
  { q: "How do I make a call on a deal?", a: "Open a deal from Deals. Under Would you invest?, pick Yes or No, say whether you've met the founders, and write one line on why. Then submit.", go: "#/deals", at: "tr[data-id], .list a, .empty .btn", btn: "Show me the deals" },
  { q: "Can I change my call?", a: "No. A call locks once you submit it, so everyone's first read stays their own. You see the others' calls only after you make yours." },
  { q: "How do I meet the founders?", a: "On the deal page, below your call, use the button that asks the member who brought the deal for an intro. They see your name and note, not your email address. If they accept, you each get the other's.", go: "#/deals", at: "tr[data-id], .list a", btn: "Show me the deals" },
  { q: "How do I invest?", a: "If the company shared its own invest link, the deal page has an Invest button. You invest straight with the company. Stag Hunt never holds or moves money. If there's no button, ask the member who brought the deal." },
  { q: "How do I share a deal?", a: "Make your investor statement first. Then click Share a deal and fill in what the company does, its space, stage and where it is based, where it is today, and the round. It goes only to the hunt you pick.", go: "#/deals/new", at: "#view form input, #view form textarea", btn: "Show me" },
  { q: "What is a hunt?", a: "A small group you choose that shares deals. Nobody is put in one for you: start your own and invite people by email, or accept an invite. Joining and leaving are always each person's choice. You only see members who share a hunt with you.", go: "#/hunts", at: "#huntform input[name=name]", btn: "Show me" },
  { q: "How do I change my check size?", a: "In your profile, under How you invest. You see deals that take a check that size or smaller. Leave it empty to see every check size.", go: "#/profile", at: "#pf-tier", btn: "Show me" },
  { q: "How do I change my emails?", a: "In your profile, under Sign-in and email, you choose whether to get new-deal emails and the Monday digest.", go: "#/profile", at: "#n-deals", btn: "Show me" },
  { q: "What does Your record show?", a: "Every deal you bring, every call you make, and every check you log. When outcomes are known, it can show how your calls turned out.", go: "#/history", at: "#view h1", btn: "Show me" },
  { q: "Something's wrong with a deal or a member", a: "Use the Report link next to any deal, call, update or member. It emails the admins. You can also block a member from their page; you stop seeing what they post." },
  { q: "What is the call rating?", a: "A chess-style rating of your yes and no calls on other members' deals with a known outcome. Everyone starts at 1200. A yes is right when the company earned a plaque (worth $10M or more), broke out, or is on track; a no is right when it's struggling or shut down. When two members called a deal differently, the one who was right takes points from the one who wasn't, more for beating a higher rating. It's marked new under 10 calls with a known outcome. Only you and people in your hunts see it, and it never changes which deals anyone sees.", go: "#/hunts", at: "#view h1", btn: "Show me my hunts" },
];
async function viewHelp() {
  const groups = [["Getting in", [1, 8, 9]], ["Deals", [2, 3, 4, 5, 12]], ["Sharing and hunts", [6, 7]], ["Your account", [10, 11]]];
  const row = (i) => { const h = HELP[i]; return `<details class="helpq" data-i="${i}"><summary><span>${esc(h.q)}</span><i aria-hidden="true"></i></summary><div class="helpa"><p>${esc(h.a)}</p>${h.go ? `<button class="btn sm ghost" type="button" data-showme="${i}">${esc(h.btn)} →</button>` : ""}</div></details>`; };
  $("#view").innerHTML = `<div class="helpwrap">
    <div class="helphead"><h1>Need help?</h1><p class="muted">Quick answers to the usual questions. Show me takes you to the spot.</p>
      <div class="helpsearch"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input type="search" id="helpq" placeholder="Search help, like invest" aria-label="Search help" autocomplete="off"></div></div>
    ${groups.map(([t, ids]) => `<section class="helpgroup"><div class="helplabel">${t}</div><div class="panel helplist">${ids.map(row).join("")}</div></section>`).join("")}
    <p class="small muted helpnone" hidden>Nothing matches. Try another word, or <a href="/contact/">contact support</a>.</p>
    <div class="helpmore">
      <a class="panel" href="/learn/how-it-works/walkthrough-investors.mp4?v=dec17v" target="_blank" rel="noopener"><b>Prefer to watch?</b><span>A short walkthrough of the whole app.</span></a>
      <a class="panel" href="/contact/" data-gethelp><b>Still stuck?</b><span>Tap Get help to send us a note. It reaches us right away.</span></a>
    </div></div>`;
  // On phones the floating Get help button is hidden in the app (it covered rows); this card opens it.
  $("[data-gethelp]")?.addEventListener("click", (e) => { const t = document.getElementById("rp-toggle"); if (t) { e.preventDefault(); e.stopPropagation(); t.click(); } });
  const q = $("#helpq"), items = $$(".helpq");
  q.addEventListener("input", () => {
    const words = q.value.toLowerCase().split(/\s+/).filter(Boolean); let shown = 0;
    items.forEach((d) => { const h = HELP[d.dataset.i], t = (h.q + " " + h.a).toLowerCase(); const ok = words.every((w) => t.includes(w)); d.hidden = !ok; if (ok) shown++; if (words.length) d.open = ok && shown === 1; });
    $$(".helpgroup").forEach((g) => (g.hidden = !$$(".helpq", g).some((d) => !d.hidden)));
    $(".helpnone").hidden = shown > 0;
  });
  $$("[data-showme]").forEach((b) => (b.onclick = () => showMe(HELP[b.dataset.showme])));
}
function showMe(h) {
  location.hash = h.go;
  let tries = 0;
  const look = () => {
    const el = h.at.split(",").map((s) => document.querySelector("#view " + s.trim().replace(/^#view /, ""))).find(Boolean);
    if (!el) { if (++tries < 30) return setTimeout(look, 100); return; }
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.remove("hl-pulse"); void el.offsetWidth; el.classList.add("hl-pulse");
    setTimeout(() => el.classList.remove("hl-pulse"), 4200);
  };
  setTimeout(look, 150);
}

// Investor statement
// Deals go only to people who say they're accredited and will keep deals confidential; accounts made
// after sign-up opened wait 30 days. The exact wording comes from the server and is kept with each statement.
// One short welcome: who you are, then the investor statement in two screens (which line fits you, then
// the promises, which carry the house rules and terms), then a clear word on what happens next.
// People who only need the statement see just those two screens.
function showStatement(canClose = false) {
  return new Promise(async (resolve) => {
    const st = await api("/api/statement");
    const me = state.me, isNew = me.accredited == null && !me.terms_accepted_at;
    const titles = { income: "Income over $200K a year", net_worth: "Net worth over $1M", license: "Series 7, 65 or 82 license",
      entity: "Investing through an entity", none: "Not accredited" };
    const steps = isNew ? 3 : 2;
    const linked = (t) => esc(t).replace("house rules", '<a href="/terms/#rules" target="_blank">house rules</a>')
      .replace("Terms of Service", '<a href="/terms/" target="_blank">Terms of Service</a>').replace("Privacy Policy", '<a href="/privacy/" target="_blank">Privacy Policy</a>');
    const progress = (n) => `<div class="ststeps" aria-label="Step ${n} of ${steps}">${Array.from({ length: steps }, (_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("")}</div>`;
    const o = document.createElement("div");
    o.className = "terms-overlay stwrap";
    o.innerHTML = `<div class="terms-card stcard" role="dialog" aria-modal="true" aria-labelledby="st-h">
      ${isNew ? `<form id="st-you" class="ststep" novalidate>
        ${progress(1)}
        <div class="tag">Welcome to Stag Hunt</div>
        <h2 id="st-h">Who are you?</h2>
        <p class="stlead">Three quick screens and you're in. Members see your name next to the deals you bring and the calls you make.</p>
        <label for="st-name">Your name</label><input id="st-name" name="name" required maxlength="80" autocomplete="name" value="${esc(me.name && !me.email.startsWith(me.name + "@") ? me.name : "")}">
        <label for="st-tier">Largest check you'd put into one company <span class="faint">(optional)</span></label><input id="st-tier" name="tier" inputmode="decimal" maxlength="20" placeholder="Any amount, like 25,000" value="${me.tier ? esc(String(me.tier)) : ""}">
        <div class="hint">You'll see deals that take a check this size or smaller. Leave it empty to see every check size.</div>
        <button class="btn block" type="submit">Continue</button>
        <button class="link small stclose st-out" type="button">Sign out</button>
        <div class="msg err"></div>
      </form>` : ""}
      <form id="st-basis" class="ststep" novalidate ${isNew ? "hidden" : ""}>
        ${progress(isNew ? 2 : 1)}
        <div class="tag">Investor statement</div>
        <h2 ${isNew ? "" : 'id="st-h"'}>Which is true for you?</h2>
        <p class="stlead">The law lets founders share their rounds only with accredited investors.</p>
        <div class="stopts" role="radiogroup" aria-label="Which is true for you?">${Object.entries(st.bases).map(([k, t]) => `<label class="stopt"><input type="radio" name="basis" value="${k}" ${me.accredited === k ? "checked" : ""}><span class="stmark"></span><span class="sttxt"><b>${esc(titles[k] || k)}</b><span>${esc(t)}</span></span></label>`).join("")}</div>
        <p class="stnone" hidden>You can still bring deals, start hunts and build your record. You won't see other members' deals until you're accredited.</p>
        <button class="btn block" type="submit">Continue</button>
        ${isNew ? '<button class="link small stclose" type="button" id="st-back">Back</button>' : canClose ? '<button class="link small stclose" type="button" id="st-close">Not now</button>' : '<button class="link small stclose" type="button" data-x="st-out">Sign out</button>'}
        <div class="msg err" role="alert"></div>
      </form>
      <form id="st-form" class="ststep" novalidate hidden>
        ${progress(steps)}
        <div class="tag">Investor statement</div>
        <h2>Last, you agree</h2>
        <div class="stopts stpromises">${st.promises.map((t, i) => `<label class="stopt"><input type="checkbox" data-i="${i}"><span class="stmark sq"></span><span class="sttxt"><span>${linked(t)}</span></span></label>`).join("")}</div>
        <button class="btn block" type="submit">${isNew ? "Join Stag Hunt" : "Save my statement"}</button>
        <button class="link small stclose" type="button" id="st-back2">Back</button>
        <div class="msg err" role="alert"></div>
      </form>
      <div id="st-done" class="ststep" hidden></div>
    </div>`;
    document.body.appendChild(o);
    const card = o.querySelector(".stcard"), you = o.querySelector("#st-you"), pick = o.querySelector("#st-basis"), f = o.querySelector("#st-form"), done = o.querySelector("#st-done");
    const show = (el) => { for (const s of card.querySelectorAll(".ststep")) s.hidden = s !== el; o.scrollTop = 0; el.querySelector("input,button")?.focus({ preventScroll: true }); };
    const busy = async (form, work) => {
      const go = form.querySelector("button[type=submit]"), msg = form.querySelector(".msg");
      go.disabled = true; msg.textContent = "";
      try { await work(); } catch (err) { msg.textContent = err.message; } finally { go.disabled = false; }
    };
    if (you) {
      you.onsubmit = (e) => {
        e.preventDefault();
        busy(you, async () => {
          if (!you.name.value.trim()) throw new Error("Add your name to go on.");
          state.me = (await api("/api/me/basics", { name: you.name.value, tier: you.tier.value })).user; renderMe(); show(pick);
        });
      };
      o.querySelector("#st-back").onclick = () => show(you);
      setTimeout(() => you.name.focus(), 50);
    }
    if (canClose && !isNew) o.querySelector("#st-close").onclick = () => { o.remove(); resolve(false); };
    // Anyone can leave before finishing, including Apple's reviewer
    for (const b of o.querySelectorAll('.st-out, [data-x="st-out"]')) b.onclick = async () => { await api("/api/auth/logout", {}); location.replace("/login"); };
    pick.addEventListener("change", () => (o.querySelector(".stnone").hidden = pick.basis.value !== "none"));
    pick.onsubmit = (e) => {
      e.preventDefault();
      busy(pick, async () => { if (!pick.basis.value) throw new Error("Pick the line that fits you."); show(f); });
    };
    o.querySelector("#st-back2").onclick = () => show(pick);
    f.onsubmit = (e) => {
      e.preventDefault();
      busy(f, async () => {
        const agree = [...f.querySelectorAll("[data-i]")].map((c) => c.checked);
        if (!agree.every(Boolean)) throw new Error("Tick every box to go on.");
        state.me = (await api("/api/me/statement", { basis: pick.basis.value, agree })).user;
        if (!isNew) { o.remove(); resolve(true); return; }
        const when = state.me.deals_open_at && new Date(state.me.deals_open_at * 1000).toLocaleDateString("en-US", { month: "long", day: "numeric" });
        done.innerHTML = `<div class="tag">You're in</div>
          <h2>Welcome, ${esc(state.me.name.split(" ")[0])}.</h2>
          ${walkthroughVideo()}
          <p class="stlead">${dealsOpen() ? "Deals are open to you now." : state.me.accredited === "none"
            ? "You can bring deals, start a hunt and build your record. Deals from other members are for accredited investors."
            : `Deals open for you on <b>${when}</b>. The 30-day wait keeps founders' rounds private and lawful.`}</p>
          <ul class="stnext"><li><b>Bring a deal</b> when you meet a founder worth backing.</li><li><b>Start a hunt</b> with the people you already trade deals with.</li>${dealsOpen() ? "<li><b>Make your calls</b>, yes or no with a line on why. Your record is yours.</li>" : "<li><b>Fill in your profile</b>, so members know who they're hunting with.</li>"}</ul>
          <button class="btn block" type="button" id="st-enter">Enter Stag Hunt</button>`;
        card.classList.add("wide");
        show(done);
        const enter = done.querySelector("#st-enter");
        wireWalkthrough(done, enter);
        enter.onclick = () => { o.remove(); resolve(true); };
      });
    };
  });
}
// One quiet empty state everywhere: a short serif line, one sentence, at most one next step.
// The members' walkthrough, shown once on the "You're in" screen. Help links to it after that.
const WT = "/learn/how-it-works/walkthrough-investors", WT_V = "dec17v";
const walkthroughVideo = () => `<div class="wtvid"><div class="wtbox"><video controls preload="metadata" playsinline poster="${WT}.jpg?v=${WT_V}" src="${WT}.mp4?v=${WT_V}"><track kind="captions" srclang="en" label="English" src="${WT}.vtt?v=${WT_V}"></video><button class="wtplay" type="button" aria-label="Play the walkthrough, 1 minute 59 seconds"><span class="wtplay-dot" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 4.2c0-.9 1-1.5 1.8-1l11.4 7.3c.7.5.7 1.5 0 2L8.8 19.8c-.8.5-1.8-.1-1.8-1z"/></svg></span><span class="wtplay-t" aria-hidden="true">Watch how it works · 1:59</span></button></div><p class="small muted">A short walkthrough of how to use Stag Hunt. <button class="link wtskip" type="button">Skip the video ↓</button></p></div>`;
// Tries to start on its own; browsers that block sound until a tap get the big play button instead.
function wireWalkthrough(root, next) {
  const v = root.querySelector(".wtvid video"), play = root.querySelector(".wtplay"), skip = root.querySelector(".wtskip");
  if (!v) return;
  v.addEventListener("play", () => (play.hidden = true));
  play.onclick = () => v.play().catch(() => {});
  skip.onclick = () => { v.pause(); next.scrollIntoView({ behavior: "smooth", block: "center" }); next.focus({ preventScroll: true }); };
  v.play().catch(() => {});
}
const emptyState = (title, line = "", action = "") => `<div class="empty"><div class="et">${title}</div>${line ? `<p>${line}</p>` : ""}${action}</div>`;
const dealsOpenOn = () => state.me.deals_open_at ? new Date(state.me.deals_open_at * 1000).toLocaleDateString("en-US", { month: "long", day: "numeric" }) : "";
// A made-up deal, clearly labeled, so a new member sees what a deal looks like before any are shared.
const sampleDeal = () => `<div class="sampledeal" aria-label="Example deal, not a real company">
  <div class="sd-top"><span class="pill">Example</span><span class="small muted">What a deal looks like. Not a real company.</span></div>
  <div class="sd-co">Northpaw</div>
  <div class="sd-one">Vet visits by video for farms</div>
  <dl class="sd-facts"><div><dt>Round</dt><dd>SAFE, $8M cap, raising $1.5M</dd></div><div><dt>How the member knows the founders</dt><dd>Worked with the CEO for six years before she started it</dd></div><div><dt>The member's own money</dt><dd>Investing $25,000</dd></div></dl>
  <div class="sd-call"><span>Would you invest?</span><span class="sd-btn">Yes</span><span class="sd-btn">No</span></div>
</div>`;
const noDealsYet = (observer) => sampleDeal() + (dealsOpen() ? emptyState("No deals yet", "When a member meets a founder worth backing, it shows up here.", observer ? "" : '<a class="btn sm" href="#/deals/new">Share the first one</a>')
  : emptyState("Deals will show here", state.me.accredited === "none" ? "Deals are for accredited investors. You can still bring deals and start hunts." : `They open for you on ${dealsOpenOn()}. Until then, bring a deal or start a hunt. <a href="/#deal" target="_blank" rel="noopener">While you wait, try a sample call</a> on a made-up deal.`));
const dealsOpen = () => state.me.deals_open_at !== null && state.me.deals_open_at * 1000 <= Date.now();
function dealGate() {
  if (dealsOpen()) return "";
  const me = state.me, again = '<button class="link" type="button" data-statement>Update your statement</button>';
  const when = me.deals_open_at && new Date(me.deals_open_at * 1000).toLocaleDateString("en-US", { month: "long", day: "numeric" });
  const msg = me.accredited == null ? `<b>Fill in your investor statement to see deals.</b> It takes a minute. <button class="link" type="button" data-statement>Start</button>`
    : me.accredited === "none" ? `<b>Deals are only for accredited investors.</b> You can still bring deals, start hunts and build your profile. If that changes, ${again}.`
    : `<b>Deals open for you on ${when}.</b> You can bring deals and start hunts now, or <a href="/#deal" target="_blank" rel="noopener">try a sample call</a>.`;
  return `<div class="notice nudge">${msg}</div>`;
}
document.addEventListener("click", async (e) => { if (e.target.closest("[data-statement]") && await showStatement(true)) router(); });

// Boot
(async function boot() {
  const r = await fetch("/api/me", { credentials: "same-origin" });
  if (!r.ok) { location.replace("/login"); return; }
  state.me = (await r.json()).user;
  document.body.classList.toggle("observer", state.me.role === "observer");
  if (state.me.view === "member") {
    const bar = document.createElement("div");
    bar.className = "viewbar";
    bar.innerHTML = 'You\'re seeing Stag Hunt as a member sees it. <button type="button" class="link">Back to admin</button>';
    bar.querySelector("button").onclick = () => switchView("admin");
    document.body.prepend(bar);
  }
  const isNew = !state.me.demo && state.me.accredited == null && !state.me.terms_accepted_at;
  if (!state.me.demo && (state.me.accredited == null || !state.me.terms_accepted_at)) await showStatement();
  // Someone who signed up from a hunt invite lands on Hunts, where the invite waits for their yes or no
  if (isNew && !location.hash.replace(/^#\/?/, "")) { try { if ((await api("/api/hunts")).invites.length) location.hash = "#/hunts"; } catch {} }
  $("#app").hidden = false;
  renderMe();
  $("#menu").onclick = () => $("#app").classList.toggle("menu");
  $(".mainwrap").addEventListener("click", (e) => { if ($("#app").classList.contains("menu") && !e.target.closest("#more")) { $("#app").classList.remove("menu"); e.preventDefault(); } }, true);
  window.addEventListener("hashchange", router);
  connect();
  await loadPhotos();
  router();
})();

// A founder's pitch, recorded
// Two ways in: send the founder a link and they pitch on their own phone, or put
// your phone on the table while you talk. Either way the audio is never saved
// (public/recorder.js) and the deal drafts itself from what was said.
const REC_QUESTIONS = ["Who pays, and how much", "Their numbers so far", "How they get customers", "Who else solves this", "What they'd own if they win", "What makes them stronger as they grow", "Their next goal", "What's blocking it"];
const pitchMessage = (url) => `Could you pitch me out loud? Open this on your phone and talk for ten minutes or so, whenever suits you: ${url}`;

function viewRecord() {
  const v = $("#view");
  if (state.me.role === "observer") { v.innerHTML = '<div class="empty">Observers can read but not post.</div>'; return; }
  const native = window.webkit?.messageHandlers?.recorder;   // the iPhone app's recorder, which keeps going with the screen locked
  const canRecord = !!(native || (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.AudioWorkletNode));
  v.innerHTML = `
    <div class="pagehead"><div><h1>Hear a founder's pitch</h1></div>${tourBtn("record")}</div>
    <div class="stack-lg" style="max-width:640px">
      <p>The founder talks, and AI drafts the deal from what they said. You check it, make your call, and share it.</p>

      <div class="panel"><div class="ph"><h3>Send the founder a link</h3></div><div class="pb">
        <p class="small" style="margin:0 0 14px">They open it on their phone and pitch out loud, whenever suits them. You get an email when it's in.</p>
        <form id="linkform" class="stack">
          <div class="field"><label for="f-founder">Who is it for?</label><input id="f-founder" name="founder" maxlength="80" placeholder="Founder's name"></div>
          <div class="row"><button class="btn" type="submit">Make a link</button></div>
          <div class="msg err"></div>
        </form>
        <div id="links"></div>
      </div></div>

      <div class="panel"><div class="ph"><h3>Sitting with the founder?</h3></div><div class="pb">
        <p class="small" style="margin:0 0 14px">Put your phone on the table and talk.</p>
        ${canRecord ? `<form id="recform" class="stack">
          ${native ? "" : `<label class="check"><input type="checkbox" name="consent" required>The founder knows I'm recording and agreed.</label>`}
          <div class="row"><button class="btn" type="submit">Start recording</button><a class="btn ghost" href="#/deals/new">Fill it in by hand</a></div>
          <div class="msg err"></div>
        </form>` : `<div class="notice">This browser can't record. Open staghunts.com in Safari or Chrome on your phone, or <a href="#/deals/new">fill the deal in by hand</a>.</div>`}
      </div></div>

      <div class="panel"><div class="ph"><h3>How it works</h3></div><div class="pb rec-terms">
        <p><b>The founder agrees first.</b> A founder with a link agrees on their own screen before anything records. In person, ${native ? "hand them your phone: they agree on it before anything records" : "tell them you're recording, and why"}. Recording someone without consent is illegal in many states, including Massachusetts.</p>
        <p><b>The audio is never saved.</b> Each minute is turned into text as it goes, then the sound is thrown away.</p>
        <p><b>Only you can see the transcript.</b> It's deleted when you share the deal, or after 7 days. Links expire after 7 days too.</p>
        <p><b>AI drafts the answers, and it can be wrong.</b> It can mishear names and numbers, so check every answer before you share the deal. It never makes a call on the deal; your call stays yours.</p>
        ${native ? "<p><b>You can lock your phone.</b> It keeps recording. A phone call pauses it, and it starts again when the call ends.</p>"
          : "<p><b>Keep the page open and the phone unlocked.</b> Locking the phone or switching apps pauses the recording.</p>"}
      </div></div>
    </div>`;

  const rec = $("#recform");
  if (rec) rec.addEventListener("submit", (e) => {
    e.preventDefault();
    submitting(rec, async () => {
      if (native) return native.postMessage({ questions: REC_QUESTIONS, name: state.me.name || "" });
      if (!rec.consent.checked) throw new Error("Confirm the founder knows you're recording and agreed.");
      await startRecorder();
    });
  });
  const lf = $("#linkform");
  lf.addEventListener("submit", (e) => {
    e.preventDefault();
    submitting(lf, async () => {
      const { id } = await api("/api/rec/links", { founder: lf.founder.value.trim() });
      lf.reset();
      await showLinks(id);
    });
  });
  showLinks();
  wireTour("record", renderSeq);
}

async function showLinks(fresh) {
  const box = $("#links");
  if (!box) return;
  let links;
  try { ({ links } = await api("/api/rec/links")); } catch (e) { box.innerHTML = `<div class="msg err">${esc(e.message)}</div>`; return; }
  if (!links.length) { box.innerHTML = ""; return; }
  const left = (l) => { const d = Math.ceil((l.expires_at - Date.now() / 1000) / 86400); return d <= 1 ? "expires today" : `expires in ${d} days`; };
  const status = (l) => l.done_at ? `<span class="pill hit">Pitch in</span> <span class="small muted">${l.minutes} min · ${ago(l.done_at)}</span>`
    : l.started ? `<span class="pill">Recording</span> <span class="small muted">${left(l)}</span>`
    : `<span class="pill">Waiting</span> <span class="small muted">${left(l)}</span>`;
  box.innerHTML = `<div class="pitchlinks">${links.map((l) => `
    <div class="pitchlink${l.id === fresh ? " fresh" : ""}" data-id="${esc(l.id)}">
      <div class="pitchlink-top"><b>${esc(l.founder || "A founder")}</b><span>${status(l)}</span></div>
      ${l.done_at ? "" : `<div class="pitchlink-url"><input readonly data-dict="1" value="${esc(l.url)}" aria-label="Link for ${esc(l.founder || "the founder")}"></div>`}
      <div class="row">
        ${l.done_at ? `<button class="btn sm" type="button" data-act="draft">Draft the deal</button>`
          : `${navigator.share ? `<button class="btn sm" type="button" data-act="share">Send</button>` : ""}<button class="btn sm ${navigator.share ? "ghost" : ""}" type="button" data-act="copy">Copy</button>`}
        <button class="link small" type="button" data-act="remove">Remove</button>
      </div>
      <div class="msg err"></div>
    </div>`).join("")}</div>`;
  box.onclick = async (e) => {
    const b = e.target.closest("button[data-act]"); if (!b) return;
    const row = b.closest(".pitchlink"), l = links.find((x) => x.id === row.dataset.id), msg = $(".msg", row);
    msg.textContent = "";
    const act = b.dataset.act;
    if (act === "share") { try { await navigator.share({ text: pitchMessage(l.url) }); } catch {} }
    if (act === "copy") {
      try { await navigator.clipboard.writeText(pitchMessage(l.url)); toast("Copied, with a short note. Paste it into a text or email."); }
      catch { const i = $("input", row); i.select(); toast("Select the link and copy it."); }
    }
    if (act === "remove") {
      if (!(await ask(l.done_at ? "Remove this pitch and delete its transcript?" : "Remove this link? It stops working right away."))) return;
      try { await api(`/api/rec/${l.id}/delete`, {}); showLinks(); } catch (err) { msg.textContent = err.message; }
    }
    if (act === "draft") {
      b.disabled = true; b.textContent = "Drafting…";
      try {
        const r = await api(`/api/rec/${l.id}/draft`, {});
        sessionStorage.setItem("recDraft", JSON.stringify({ rec_id: l.id, founder: l.founder || "", link: true, draft: r.draft, transcript: r.transcript, truncated: r.truncated, gaps: 0 }));
        location.hash = "#/deals/new";
      } catch (err) { msg.textContent = err.message; b.disabled = false; b.textContent = "Draft the deal"; }
    }
  };
  if (fresh && navigator.share) { const s = $(`.pitchlink.fresh button[data-act=share]`, box); if (s) s.focus(); }
}

async function startRecorder() {
  let rec;
  const cap = await startCapture((n) => `/api/rec/${rec.id}/seg/${n}`, async () => { rec = await api("/api/rec", { consent: true }); });

  const ov = document.createElement("div");
  ov.className = "rec-live";
  ov.innerHTML = `
    <div class="rec-top"><span class="rec-dot" aria-hidden="true"></span><span>Recording · the founder agreed</span></div>
    <div class="rec-time">0:00</div>
    <div class="rec-note" hidden></div>
    <div class="rec-ask"><div class="rec-ask-h">Remember to ask about</div>${REC_QUESTIONS.map((q) => `<button type="button" class="rec-q" aria-pressed="false">${q}</button>`).join("")}</div>
    <div class="rec-actions"><button class="btn rec-stop" type="button">Stop and draft</button>
      <button class="link small rec-cancel" type="button">Cancel and delete</button></div>`;
  document.body.appendChild(ov);
  document.body.classList.add("recording");
  const started = Date.now();
  const timeEl = $(".rec-time", ov), dot = $(".rec-dot", ov), note = $(".rec-note", ov);
  const say = (t) => { note.textContent = t; note.hidden = !t; };
  ov.querySelectorAll(".rec-q").forEach((b) => b.onclick = () => b.setAttribute("aria-pressed", b.classList.toggle("on")));   // on screen only, nothing saved
  const tick = setInterval(() => {
    const s = Math.floor((Date.now() - started) / 1000);
    timeEl.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    dot.style.transform = `scale(${1 + Math.min(cap.level() * 4, 1.2)})`;
    if (s > 20 && !cap.heard()) say("Can't hear anything yet. Check that the microphone is allowed and not covered.");
    else if (cap.heard() && note.textContent.startsWith("Can't hear")) say("");
  }, 200);
  cap.onResume = () => say("The recording paused while the screen was off or another app was open. It's listening again.");
  const close = () => { clearInterval(tick); ov.remove(); document.body.classList.remove("recording"); };

  $(".rec-cancel", ov).onclick = async () => {
    if (!(await ask("Stop recording and delete everything captured so far?"))) return;
    cap.stop(); close();
    try { await api(`/api/rec/${rec.id}/delete`, {}); } catch {}
    toast("Recording deleted.");
  };
  $(".rec-stop", ov).onclick = async () => {
    clearInterval(tick);
    ov.innerHTML = `<div class="rec-work"><div class="rec-time small-t">Turning the conversation into a draft…</div><p>Usually under a minute. Keep this page open.</p><div class="msg err"></div></div>`;
    try {
      await cap.finish();
      const r = await api(`/api/rec/${rec.id}/draft`, {});
      sessionStorage.setItem("recDraft", JSON.stringify({ rec_id: rec.id, draft: r.draft, transcript: r.transcript, truncated: r.truncated, gaps: cap.failed.length }));
      close();
      location.hash = "#/deals/new";
      if (location.hash === "#/deals/new") router();
    } catch (e) {
      $(".msg", ov).textContent = e.message;
      ov.querySelector(".rec-work").insertAdjacentHTML("beforeend", `<div class="row" style="justify-content:center;margin-top:16px"><a class="btn" href="#/deals/new">Fill it in by hand</a></div>`);
      ov.querySelector("a.btn").onclick = close;
    }
  };
}
