// The page a founder opens from a "pick a time" email (Dec 6). They pick one of the times the member
// offered, or say none work. Booking makes a Google Calendar invite with a Meet link for both of them.
// Times show in this browser's own time zone. Looks: the gold-line cards of the homepage (styles in index.html).
"use strict";
(function () {
  // Dec 11: our own "are you sure" sheet (style.css .sheet), in place of the browser's grey confirm box.
  function askSheet(text, ok, cancel) {
    return new Promise((done) => {
      const w = document.createElement("div"); w.className = "sheetwrap"; w.style.zIndex = "1000";
      w.innerHTML = '<div class="sheet" role="alertdialog" aria-modal="true"><p></p><div class="sheet-btns"><button type="button" class="btn ghost" data-a="no"></button><button type="button" class="btn" data-a="yes"></button></div></div>';
      w.querySelector("p").textContent = text; w.querySelector('[data-a="no"]').textContent = cancel; w.querySelector('[data-a="yes"]').textContent = ok;
      const prev = document.activeElement;
      const end = (yes) => { removeEventListener("keydown", key, true); w.remove(); try { prev && prev.focus({ preventScroll: true }); } catch (e) {} done(yes); };
      const key = (e) => { if (e.key === "Escape") { e.preventDefault(); end(false); } };
      w.addEventListener("click", (e) => { const a = e.target.closest("[data-a]"); if (a) end(a.dataset.a === "yes"); else if (e.target === w) end(false); });
      addEventListener("keydown", key, true);
      document.body.appendChild(w); w.querySelector('[data-a="no"]').focus();
    });
  }
  const box = document.getElementById("call");
  const token = location.hash.slice(1);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const zone = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return ""; } })();
  const day = (s) => new Date(s * 1000).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  const time = (s) => new Date(s * 1000).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const api = async (path, body) => {
    const res = await fetch(`/api/call/${token}${path}`, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    let data = {}; try { data = await res.json(); } catch {}
    if (!res.ok) throw new Error(data.message || "Something went wrong. Try again in a moment.");
    return data;
  };
  const say = (html) => { box.innerHTML = html; };
  const card = (inner) => `<div class="ccard">${inner}<div class="cerr" id="cerr" role="alert" hidden></div></div>`;
  const note = (tag, text) => say(card(`<div class="ctag">${tag}</div><div class="cnote" style="margin-top:0">${text}</div>`));
  const err = (m) => { const e = document.getElementById("cerr"); if (e) { e.textContent = m; e.hidden = false; } };

  async function open() {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return note("This link", "This link isn't complete. Copy the whole link from the email and open it again.");
    let c;
    try { c = await api(""); } catch (e) { return note("This link", esc(e.message)); }
    if (c.status === "booked") return booked(c);
    if (c.status === "canceled") return note("Canceled", `This call was canceled. ${esc(c.member)} may reach out again with new times.`);
    if (c.status === "other_times") return note("Sent", `You asked ${esc(c.member)} for other times. If they send new ones, a new email comes with a new link.`);
    if (c.status === "held") return note("Done", "This call has taken place.");
    if (c.status !== "offered" || !c.slots.length) { say(card(`<div class="ctag">These times have passed</div>${otherForm(c)}`)); return wireOther(c); }
    say(`<p class="asub">${esc(c.member)}, an investor in Stag Hunt, would like a ${c.minutes}-minute call about ${esc(c.company)}.</p>` + card(`
      <div class="ctag">Pick a time</div>
      <div class="slots">${c.slots.map((s) => `<button class="cbtn" type="button" data-slot="${s}"><span class="d">${esc(day(s))}</span><span class="t">${esc(time(s))}</span></button>`).join("")}</div>
      <div class="cnote">${zone ? `Times are in your time zone (${esc(zone.replace(/_/g, " "))}). ` : ""}Google Calendar sends you both an invite with a Google Meet link. ${esc(c.member)} sees your name and email on it.</div>
      <button class="clink" type="button" id="none">None of these work</button>
      <div id="otherbox" hidden>${otherForm(c)}</div>`));
    box.querySelectorAll("[data-slot]").forEach((b) => (b.onclick = async () => {
      const all = box.querySelectorAll("[data-slot]");
      all.forEach((x) => (x.disabled = true));
      b.classList.add("busy"); b.querySelector(".t").textContent = "Booking…";
      try { const r = await api("/pick", { slot: Number(b.dataset.slot) }); booked({ ...c, starts_at: r.starts_at, meet_url: r.meet_url }); }
      catch (e) { err(e.message); b.classList.remove("busy"); b.querySelector(".t").textContent = time(Number(b.dataset.slot)); all.forEach((x) => (x.disabled = false)); }
    }));
    document.getElementById("none").onclick = () => { const o = document.getElementById("otherbox"); o.hidden = !o.hidden; if (!o.hidden) document.getElementById("onote").focus(); };
    wireOther(c);
  }
  function otherForm(c) {
    return `<form id="oform" class="oform" novalidate><label for="onote">A note for ${esc(c.member)} (optional)</label>
      <textarea id="onote" maxlength="600" rows="3" placeholder="For example: weekdays after 3pm Eastern work best."></textarea>
      <button class="cbtn" type="submit">Ask for other times</button></form>`;
  }
  function wireOther(c) {
    const f = document.getElementById("oform");
    if (!f) return;
    f.onsubmit = async (e) => {
      e.preventDefault();
      const b = f.querySelector("button"); b.disabled = true;
      try { await api("/other", { note: document.getElementById("onote").value }); note("Sent", `${esc(c.member)} may offer new times by email.`); }
      catch (x) { err(x.message); b.disabled = false; }
    };
  }
  function booked(c) {
    say(card(`
      <div class="ctag">You're booked</div>
      <div class="cbig">${esc(day(c.starts_at))}</div>
      <div class="ctime">${esc(time(c.starts_at))}</div>
      <div class="cnote">With ${esc(c.member)}, ${c.minutes} minutes. The calendar invite is in your email.</div>
      ${c.meet_url ? `<a class="cbtn go" href="${esc(c.meet_url)}" target="_blank" rel="noopener noreferrer">Join Google Meet</a>` : ""}
      <button class="clink" type="button" id="ccancel">Cancel the call</button>`));
    const x = document.getElementById("ccancel");
    x.onclick = async () => {
      if (!(await askSheet("Cancel this call? Google Calendar tells both of you.", "Yes, cancel it", "Keep the call"))) return;
      x.disabled = true;
      try { await api("/cancel", {}); note("Canceled", `${esc(c.member)} has been told.`); }
      catch (e) { err(e.message); x.disabled = false; }
    };
  }
  open();
})();
