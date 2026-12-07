// Stag Hunt Weekly email (Dec 7 redesign). One pure function so it can be previewed outside the Worker.
// Email-safe: tables, inline styles, no scripts. Gmail and Outlook drop <details>, so nothing is hidden:
// each company is a card that scans in a few seconds (name, stage, one line, a small facts grid),
// with the longer notes under short gold labels.

// The site's palette (public/style.css :root), Dec 7
const INK = "#1B2233", NAVY = "#14244A", MUTED = "#57596A", FAINT = "#8C8E98", RULE = "#DDD6C9",
  GOLD = "#7F6430", GOLD_LINE = "#B89A5E", PAPER = "#F9F7F2", CARD = "#FFFFFF", TINT = "#FDFBF6";
const SERIF = "'Cormorant Garamond',Georgia,'Times New Roman',serif";
const BODY = "Georgia,'Times New Roman',serif";
const SANS = "Inter,-apple-system,'Helvetica Neue',Arial,sans-serif";

const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad2 = (n) => String(n).padStart(2, "0");
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return "Source"; } };
const day = (d) => { if (!d) return null; const t = new Date(d + "T12:00:00Z"); return isNaN(t) ? null : t.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }); };

function kicker(t, color = GOLD) {
  return `<div style="font:600 11px/1.4 ${SANS};letter-spacing:.24em;text-transform:uppercase;color:${color}">${t}</div>`;
}
function stagePill(stage) {
  return stage ? `<span style="display:inline-block;border:1px solid ${GOLD_LINE};border-radius:99px;padding:3px 10px;font:600 10px/1.3 ${SANS};letter-spacing:.14em;text-transform:uppercase;color:${GOLD};white-space:nowrap">${esc(stage)}</span>` : "";
}
function facts(i) {
  const cells = [["Raised", i.amount], ["Led by", i.lead], ["Where", i.region], ["Announced", day(i.announced_on)]].filter((c) => c[1]);
  if (!cells.length) return "";
  const rows = [];
  for (let k = 0; k < cells.length; k += 2) {
    const td = (c) => c ? `<td width="50%" valign="top" style="padding:10px 14px;border-top:1px solid ${RULE}">
      <div style="font:600 10px/1.4 ${SANS};letter-spacing:.16em;text-transform:uppercase;color:${FAINT}">${c[0]}</div>
      <div style="padding-top:3px;font:15px/1.45 ${BODY};color:${INK}">${esc(c[1])}</div></td>` : `<td width="50%" style="border-top:1px solid ${RULE}">&nbsp;</td>`;
    rows.push(`<tr>${td(cells[k])}${td(cells[k + 1])}</tr>`);
  }
  return `<tr><td style="padding:16px 0 4px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${TINT};border:1px solid ${RULE};border-radius:8px;border-collapse:separate">${rows.join("").replace("border-top:1px solid " + RULE, "border-top:0").replace("border-top:1px solid " + RULE, "border-top:0")}</table></td></tr>`;
}
function note(label, text) {
  if (!text) return "";
  return `<tr><td style="padding:14px 0 0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td width="2" style="width:2px;background:${GOLD_LINE};font-size:0;line-height:0">&nbsp;</td>
      <td style="padding:0 0 0 14px">${kicker(esc(label))}<div style="padding-top:4px;font:15px/1.6 ${BODY};color:#2E3445">${esc(text)}</div></td>
    </tr></table></td></tr>`;
}
function card(i, n, lockedLine) {
  const name = i.url ? `<a href="${esc(i.url)}" style="color:${NAVY};text-decoration:none">${esc(i.company)}</a>` : esc(i.company);
  const sources = i.sources && i.sources.length
    ? `<tr><td style="padding:16px 0 0;font:13px/1.6 ${BODY};color:${FAINT}">Sources: ${i.sources.map((s) => `<a href="${esc(s)}" style="color:${MUTED};text-decoration:underline">${esc(host(s))}</a>`).join(` <span style="color:${GOLD_LINE}">&middot;</span> `)}</td></tr>` : "";
  return `<tr><td id="${slug(i.company)}" style="padding:0 0 18px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${CARD};border:1px solid ${RULE};border-radius:12px;border-collapse:separate">
  <tr><td class="cpad" style="padding:24px 26px 24px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr><td valign="top"><span style="font:italic 400 15px/1 ${SERIF};color:${GOLD}">${pad2(n)}</span></td><td align="right" valign="top">${stagePill(i.stage)}</td></tr>
      <tr><td colspan="2" style="padding:6px 0 0;font:500 27px/1.15 ${SERIF};color:${NAVY}">${name}</td></tr>
      <tr><td colspan="2" style="padding:8px 0 0;font:17px/1.55 ${BODY};color:${INK}">${esc(i.one_liner)}</td></tr>
      ${i.locked ? "" : `<tr><td colspan="2">${'<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + facts(i) + note("Why it matters", i.why) + note("Founders", i.founders) + note("Best fit", i.best_fit) + note("Still checking", i.unclear) + sources + "</table>"}</td></tr>`}
      ${false && i.locked && lockedLine ? `<tr><td colspan="2" style="padding:12px 0 0;font:italic 14px/1.5 ${BODY};color:${FAINT}">${lockedLine}</td></tr>` : ""}
    </table>
  </td></tr></table></td></tr>`;
}
function section(label, count) {
  return `<tr><td style="padding:30px 0 16px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td style="white-space:nowrap;padding-right:14px">${kicker(esc(label))}</td>
      <td width="100%" style="border-bottom:1px solid ${GOLD_LINE};font-size:0;line-height:0">&nbsp;</td>
      <td style="white-space:nowrap;padding-left:14px;font:italic 14px/1 ${SERIF};color:${FAINT}">${count}</td>
    </tr></table></td></tr>`;
}
function glance(all) {
  const row = (i, n) => `<tr>
    <td width="30" valign="top" style="padding:9px 0;border-top:1px solid ${RULE};font:italic 15px/1.4 ${SERIF};color:${GOLD}">${pad2(n)}</td>
    <td valign="top" style="padding:9px 0;border-top:1px solid ${RULE}"><a href="#${slug(i.company)}" style="font:500 18px/1.3 ${SERIF};color:${NAVY};text-decoration:none">${esc(i.company)}</a></td>
    <td align="right" valign="top" style="padding:11px 0 9px 10px;border-top:1px solid ${RULE};font:13px/1.4 ${BODY};color:${MUTED};white-space:nowrap">${esc([i.stage, i.amount].filter(Boolean).join(" · "))}</td></tr>`;
  return `<tr><td style="padding:26px 0 0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${CARD};border:1px solid ${GOLD_LINE};border-radius:12px;border-collapse:separate"><tr><td style="padding:20px 24px 12px">
      ${kicker("At a glance")}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:10px">${all.map((i) => row(i, i._n)).join("")}</table>
    </td></tr></table></td></tr>`;
}
function button(href, label) {
  return `<a href="${esc(href)}" style="display:inline-block;background:${CARD};color:${NAVY};text-decoration:none;font:500 18px/1 ${SERIF};border:1px solid ${GOLD_LINE};border-radius:10px;padding:15px 28px">${esc(label)}</a>`;
}

// feed: { rounds, picks } from splitFeed. opts: { week, payUrl, siteUrl, address, unsub }
export function weeklyMail({ rounds, picks }, opts) {
  const all = [...rounds, ...picks];
  all.forEach((i, k) => { i._n = k + 1; });
  const locked = all.some((i) => i.locked);
  const lockedLine = "Amount, lead, founders, why it matters and every source are in the full edition.";
  const counts = [rounds.length && `${rounds.length} round${rounds.length === 1 ? "" : "s"}`, picks.length && `${picks.length} pick${picks.length === 1 ? "" : "s"}`].filter(Boolean).join(" · ");
  const subject = `${rounds.length ? `${rounds.length} hot round${rounds.length === 1 ? "" : "s"}` : `${picks.length} pick${picks.length === 1 ? "" : "s"}`} this week · Stag Hunt`;
  const mark = `<table role="presentation" cellpadding="0" cellspacing="0" style="border:1.5px solid ${NAVY};border-collapse:separate"><tr><td width="7" height="7" style="width:7px;height:7px;font-size:0;line-height:0;background:${NAVY}">&nbsp;</td><td width="7" height="7" style="width:7px;height:7px;font-size:0;line-height:0">&nbsp;</td></tr><tr><td width="7" height="7" style="width:7px;height:7px;font-size:0;line-height:0">&nbsp;</td><td width="7" height="7" style="width:7px;height:7px;font-size:0;line-height:0;background:${NAVY}">&nbsp;</td></tr></table>`;
  const preheader = all.slice(0, 3).map((i) => i.company).join(", ") + (all.length > 3 ? ` and ${all.length - 3} more` : "");

  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><link href="https://staghunts.com/fonts/web.css?v=1" rel="stylesheet"><meta name="supported-color-schemes" content="light"><title>${esc(subject)}</title>
<style>:root{color-scheme:light only}@media (max-width:520px){.wrap{padding:22px 12px 34px!important}.cpad{padding:20px 18px!important}}</style></head>
<body style="margin:0;padding:0;background:${PAPER};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAPER}"><tr><td align="center" class="wrap" style="padding:34px 16px 44px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
  <tr><td align="center" style="padding:0 0 22px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="padding-right:10px;vertical-align:middle">${mark}</td><td style="font:500 22px/1 ${SERIF};color:${INK};vertical-align:middle">Stag Hunt</td></tr></table></td></tr>
  <tr><td style="border-top:2px solid #9A7B3F;padding:30px 0 0" align="center">
    ${kicker("Stag Hunt Weekly")}
    <div style="padding:12px 0 6px;font:400 40px/1.1 ${SERIF};color:${INK}">This week&#8217;s hunt</div>
    <div style="font:italic 17px/1.5 ${SERIF};color:${MUTED}">Week of ${esc(opts.week)}${counts ? ` &nbsp;&middot;&nbsp; ${counts}` : ""}</div>
    <div style="padding-top:10px;font:14px/1.6 ${BODY};color:${FAINT}">Every item was checked against public sources before it went out.</div>
  </td></tr>
  ${glance(all)}
  ${rounds.length ? section("Hottest pre-seed and seed rounds", rounds.length) + rounds.map((i) => card(i, i._n, lockedLine)).join("") : ""}
  ${picks.length ? section("Deal flow picks", picks.length) + picks.map((i) => card(i, i._n, lockedLine)).join("") : ""}
  <tr><td align="center" style="padding:18px 0 0">
    ${locked ? `<div style="font:15px/1.6 ${BODY};color:${MUTED};padding:0 10px 16px">The full version has the amount, lead, founders, why each one could be a moonshot, and every source.</div>${button(opts.payUrl, "Get the full newsletter")}`
      : button(`${opts.siteUrl}/picks/`, "See them all")}
  </td></tr>
  <tr><td style="padding:36px 0 0"><div style="border-top:1px solid ${RULE};font-size:0;line-height:0">&nbsp;</div></td></tr>
  <tr><td align="center" style="padding:18px 0 0;font:13px/1.7 ${BODY};color:${FAINT}">Public startups from public sources. Not investment advice.<br>
    <span style="font-style:italic">${esc(opts.address)}</span><br><a href="${opts.unsub}" style="color:${MUTED}">Unsubscribe</a></td></tr>
</table></td></tr></table></body></html>`;

  const line = (i) => `${pad2(i._n)}  ${i.company}${i.stage ? ` (${i.stage})` : ""}\n    ${i.one_liner}` +
    (i.locked ? "" : [["Raised", i.amount], ["Led by", i.lead], ["Where", i.region], ["Why it matters", i.why], ["Founders", i.founders], ["Still checking", i.unclear]]
      .filter((c) => c[1]).map((c) => `\n    ${c[0]}: ${c[1]}`).join("") + (i.sources && i.sources.length ? `\n    Sources: ${i.sources.join(" ")}` : ""));
  const text = [`STAG HUNT WEEKLY · Week of ${opts.week}`, "Every item was checked against public sources before it went out.",
    rounds.length ? `HOTTEST PRE-SEED AND SEED ROUNDS\n\n${rounds.map(line).join("\n\n")}` : "",
    picks.length ? `DEAL FLOW PICKS\n\n${picks.map(line).join("\n\n")}` : "",
    locked ? `The full version has the amount, lead, founders, why each one could be a moonshot, and every source: ${opts.payUrl}` : `See them all: ${opts.siteUrl}/picks/`,
    `Public startups from public sources. Not investment advice.\n${opts.address}\nUnsubscribe: ${opts.unsub}`].filter(Boolean).join("\n\n");
  all.forEach((i) => { delete i._n; });
  return [subject, text, html];
}

// Student code email (Dec 7): matches the student page. Six digit tiles in lining figures (Georgia's
// old-style numerals bob up and down), a gold kicker, and one quiet line on what the code is for.
export function studentCodeMail(code, email) {
  const digits = String(code).split("").map((d) => `<td align="center" valign="middle" width="46" height="58" style="width:46px;height:58px;border:1px solid ${GOLD_LINE};border-radius:8px;background:${TINT};font:600 28px/58px ${SANS};color:${NAVY};font-variant-numeric:lining-nums tabular-nums">${d}</td>`)
    .join(`<td width="8" style="width:8px;font-size:0;line-height:0">&nbsp;</td>`);
  const mark = `<table role="presentation" cellpadding="0" cellspacing="0" style="border:1.5px solid ${NAVY};border-collapse:separate"><tr><td width="7" height="7" style="width:7px;height:7px;font-size:0;line-height:0;background:${NAVY}">&nbsp;</td><td width="7" height="7" style="width:7px;height:7px;font-size:0;line-height:0">&nbsp;</td></tr><tr><td width="7" height="7" style="width:7px;height:7px;font-size:0;line-height:0">&nbsp;</td><td width="7" height="7" style="width:7px;height:7px;font-size:0;line-height:0;background:${NAVY}">&nbsp;</td></tr></table>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><link href="https://staghunts.com/fonts/web.css?v=1" rel="stylesheet"><meta name="supported-color-schemes" content="light"><title>Your Stag Hunt student code</title></head>
<body style="margin:0;padding:0;background:${PAPER};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">Your code is ${esc(code)}. It works for 15 minutes.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAPER}"><tr><td align="center" style="padding:38px 14px 44px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
  <tr><td align="center" style="padding:0 0 24px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="padding-right:10px;vertical-align:middle">${mark}</td><td style="font:500 22px/1 ${SERIF};color:${INK};vertical-align:middle">Stag Hunt</td></tr></table></td></tr>
  <tr><td style="background:${CARD};border:1px solid ${RULE};border-top:2px solid #9A7B3F;border-radius:0 0 14px 14px;padding:40px 28px 36px" align="center">
    ${kicker("Stag Hunt Weekly &nbsp;&middot;&nbsp; Students")}
    <div style="padding:14px 0 8px;font:400 34px/1.15 ${SERIF};color:${INK}">Your student code</div>
    <div style="font:italic 17px/1.5 ${SERIF};color:${MUTED}">For ${esc(email)}</div>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px auto 26px;border-collapse:separate"><tr>${digits}</tr></table>
    <div style="font:15px/1.6 ${BODY};color:${MUTED}">Enter it on the Stag Hunt page. It works for 15 minutes.</div>
  </td></tr>
  <tr><td align="center" style="padding:22px 10px 0;font:13px/1.7 ${BODY};color:${FAINT}">Didn't ask for this? You can ignore this email.</td></tr>
</table></td></tr></table></body></html>`;
  return html;
}
