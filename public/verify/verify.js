// The page a founder opens from a "did this member invest?" email. Yes, no, or not yet; a yes is signed.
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
    verified: (v) => `Thank you. We've noted that ${esc(v.member)}'s money arrived.`,
    declined: (v) => `Thank you. ${esc(v.member)}'s deal stays unverified, and we'll take a look.`,
    not_yet: () => "Thank you. Open this link again once the investment is in, and answer then.",
  };

  async function open() {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return note("This link", "This link isn't complete. Copy the whole link from the email and open it again.");
    let v;
    try { v = await api(); } catch (e) { return note("This link", esc(e.message)); }
    if (v.status === "verified" || v.status === "declined") return note("Answered", "This request has already been answered. Thank you.");
    if (v.status !== "waiting" && v.status !== "not_yet") return note("This link", "This request has ended.");
    const how = v.invested_as === "own_entity" ? ` through ${esc(v.investor)}` : "";
    say(`<p class="asub">${esc(v.member)} said they invested in ${esc(v.company)}'s current round${how} and asked us to confirm it with you.</p>` + card(`
      <div class="ctag">Did the money arrive?</div>
      <div class="slots">
        <button class="cbtn" type="button" data-answer="yes"><span class="t">Yes, it arrived</span></button>
        <button class="cbtn" type="button" data-answer="not_yet"><span class="t">Not yet, still closing</span></button>
        <button class="cbtn" type="button" data-answer="no"><span class="t">No</span></button>
      </div>
      <div class="cnote">We don't ask for or show any amount. Your answer only marks whether ${esc(v.member)}'s own money is in the round. It says nothing else about ${esc(v.company)}.</div>`));
    const send = async (b, body) => {
      const all = box.querySelectorAll("button");
      all.forEach((x) => (x.disabled = true));
      b.classList.add("busy");
      try { const r = await api(body); note("Thank you", THANKS[r.status](v)); }
      catch (e) { err(e.message); b.classList.remove("busy"); all.forEach((x) => (x.disabled = false)); }
    };
    box.querySelectorAll("[data-answer]").forEach((b) => (b.onclick = () => (b.dataset.answer === "yes" ? signYes(v, send) : send(b, { answer: b.dataset.answer }))));
  }

  // A yes is a statement, so the founder signs it.
  function signYes(v, send) {
    say(card(`
      <div class="ctag">Confirm</div>
      <form class="oform cform" id="sign">
        <p class="cnote" style="margin:0 0 18px">${esc(v.investor)} is on our SAFE or cap table for this round, and the money has arrived at ${esc(v.company)}.</p>
        <label class="check"><input type="checkbox" id="s-ins" required><span>${esc(v.member)} doesn't work at ${esc(v.company)} and isn't family of anyone who does.</span></label>
        <label for="s-name" style="margin-top:14px">Your full name</label><input id="s-name" maxlength="120" required autocomplete="name">
        <label for="s-title" style="margin-top:12px">Your title</label><input id="s-title" maxlength="120" required autocomplete="organization-title" placeholder="Founder and CEO">
        <p class="cnote" style="margin:14px 0 0">By confirming, you say this is true and that you can answer for ${esc(v.company)}.</p>
        <button class="cbtn go" type="submit"><span class="t">Confirm</span></button>
      </form>
      <button class="clink" type="button" id="s-back">Go back</button>`));
    document.getElementById("s-back").onclick = open;
    const f = document.getElementById("sign");
    f.onsubmit = (e) => {
      e.preventDefault();
      send(f.querySelector("button[type=submit]"), { answer: "yes", not_insider: document.getElementById("s-ins").checked,
        signer_name: document.getElementById("s-name").value.trim(), signer_title: document.getElementById("s-title").value.trim() });
    };
  }
  open();
})();
