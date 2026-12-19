// The page a founder opens from a "did this member invest?" email. One answer: yes, no, or not yet.
// Looks: the gold-line cards of the pick-a-time page (styles in index.html).
"use strict";
(function () {
  const box = document.getElementById("call");
  const token = location.hash.slice(1);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const api = async (body) => {
    const res = await fetch(`/api/verify/${token}`, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    let data = {}; try { data = await res.json(); } catch {}
    if (!res.ok) throw new Error(data.message || "Something went wrong. Try again in a moment.");
    return data;
  };
  const say = (html) => { box.innerHTML = html; };
  const card = (inner) => `<div class="ccard">${inner}<div class="cerr" id="cerr" role="alert" hidden></div></div>`;
  const note = (tag, text) => say(card(`<div class="ctag">${tag}</div><div class="cnote" style="margin-top:0">${text}</div>`));
  const err = (m) => { const e = document.getElementById("cerr"); if (e) { e.textContent = m; e.hidden = false; } };
  const THANKS = {
    verified: (v) => `Thank you. ${esc(v.member)}'s deal now shows as verified on Stag Hunt.`,
    declined: (v) => `Thank you. ${esc(v.member)}'s deal stays unverified, and we'll take a look.`,
    not_yet: () => "Thank you. Open this link again once the investment is in, and answer then.",
  };

  async function open() {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return note("This link", "This link isn't complete. Copy the whole link from the email and open it again.");
    let v;
    try { v = await api(); } catch (e) { return note("This link", esc(e.message)); }
    if (v.status === "verified" || v.status === "declined") return note("Answered", "This request has already been answered. Thank you.");
    if (v.status !== "waiting" && v.status !== "not_yet") return note("This link", "This request has ended.");
    say(`<p class="asub">${esc(v.member)} said they invested in ${esc(v.company)}'s current round and asked us to confirm it with you.</p>` + card(`
      <div class="ctag">Did they invest?</div>
      <div class="slots">
        <button class="cbtn" type="button" data-answer="yes"><span class="t">Yes, they invested</span></button>
        <button class="cbtn" type="button" data-answer="not_yet"><span class="t">Not yet, still closing</span></button>
        <button class="cbtn" type="button" data-answer="no"><span class="t">No</span></button>
      </div>
      <div class="cnote">We don't ask for or show any amount. Your answer only marks whether ${esc(v.member)}'s own money is in the round. It says nothing else about ${esc(v.company)}.</div>`));
    box.querySelectorAll("[data-answer]").forEach((b) => (b.onclick = async () => {
      const all = box.querySelectorAll("[data-answer]");
      all.forEach((x) => (x.disabled = true));
      b.classList.add("busy");
      try { const r = await api({ answer: b.dataset.answer }); note("Thank you", THANKS[r.status](v)); }
      catch (e) { err(e.message); b.classList.remove("busy"); all.forEach((x) => (x.disabled = false)); }
    }));
  }
  open();
})();
