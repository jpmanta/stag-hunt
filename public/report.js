// Dec 14, 2026 (Jonathan: "a place where a user can submit any troubles they go through on the site", "an immediate
// thing they can do", "make it like my accessibility features"). A Get help button on every page, just above Reading
// help, with the same look, and a panel like Reading help's: something's broken, request a change, or I need help.
// It sends the page's address, the browser and screen size, and the last few page errors, so we can see what they saw.
// Signed-in members send from their account; anyone else may add an email for a reply. It goes to the admins by email
// (and to a phone, when REPORT_NTFY_TOPIC is set on the server). Nothing is stored.
"use strict";
(function () {
  if (document.getElementById("rp-toggle")) return;
  const errs = [];
  const keep = (m) => { if (m) { errs.push(String(m).slice(0, 200)); if (errs.length > 5) errs.shift(); } };
  addEventListener("error", (e) => keep(e.message));
  addEventListener("unhandledrejection", (e) => keep(e.reason && (e.reason.message || e.reason)));

  const KINDS = [
    ["broken", "Something's broken", "What went wrong?", "What you tried, and what happened instead."],
    ["change", "Request a change", "What would you change?", "What you'd like to be different, and why."],
    ["help", "I need help", "What can we help with?", "Tell us where you're stuck."],
  ];
  const icon = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9.4 9.3a2.7 2.7 0 0 1 5.2.9c0 1.8-2.6 2.3-2.6 3.9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="17.2" r="1.15" fill="currentColor"/></svg>';
  let signedIn = null, kind = KINDS[0][0];

  function build() {
    document.body.insertAdjacentHTML("beforeend", `
      <button id="rp-toggle" type="button" aria-expanded="false" aria-controls="rp-panel" title="Get help">${icon}<span>Get help</span></button>
      <form id="rp-panel" role="dialog" aria-modal="false" aria-labelledby="rp-title" tabindex="-1" novalidate hidden>
        <div class="rp-head"><div><h2 id="rp-title">Get help</h2><p class="rp-intro">Tell us what happened. It reaches us right away.</p></div><button type="button" class="rp-x" aria-label="Close Get help">&times;</button></div>
        <div class="rp-body">
          <section><h3>What do you need?</h3>
            <div class="seg" role="radiogroup" aria-label="What do you need?">${KINDS.map(([v, t], i) => `<button type="button" role="radio" data-v="${v}" aria-checked="${i === 0}">${t}</button>`).join("")}</div>
          </section>
          <section><label class="lbl" for="rp-msg">${KINDS[0][2]}</label>
            <textarea id="rp-msg" name="message" rows="5" maxlength="3000" placeholder="${KINDS[0][3]}"></textarea>
            <div class="rp-email" hidden><label class="lbl" for="rp-email">Your email, so we can reply</label><input id="rp-email" name="email" type="email" autocomplete="email"></div>
            <input name="website" tabindex="-1" autocomplete="off" aria-hidden="true" class="rp-hp">
            <p class="hint">We'll include this page's address and your browser, so we can see what you saw.</p>
            <p class="rp-out" role="status"></p>
            <button type="submit" class="b go">Send</button>
          </section>
        </div>
        <div class="rp-done" hidden><p>Thank you. We got it and will get back to you soon.</p><button type="button" class="b" data-again>Send another</button></div>
      </form>`);
    wire();
  }

  function wire() {
    const t = document.getElementById("rp-toggle"), p = document.getElementById("rp-panel");
    const msg = p.querySelector("#rp-msg"), out = p.querySelector(".rp-out"), send = p.querySelector("[type=submit]");
    const open = async (on) => {
      p.hidden = !on; t.setAttribute("aria-expanded", String(on));
      if (!on) { t.focus(); return; }
      const a = document.getElementById("a11y-panel"); if (a && !a.hidden) a.querySelector(".a11y-x")?.click();
      msg.focus();
      if (signedIn === null) {
        try { signedIn = !!(await (await fetch("/api/signed-in", { credentials: "same-origin" })).json()).in; } catch { signedIn = false; }
        p.querySelector(".rp-email").hidden = signedIn;
      }
    };
    t.onclick = () => open(true);
    p.querySelector(".rp-x").onclick = () => open(false);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !p.hidden) open(false); });
    document.addEventListener("click", (e) => { if (!p.hidden && !p.contains(e.target) && !t.contains(e.target)) open(false); });
    document.getElementById("a11y-toggle")?.addEventListener("click", () => { if (!p.hidden) { p.hidden = true; t.setAttribute("aria-expanded", "false"); } });
    p.querySelectorAll(".seg button").forEach((b) => (b.onclick = () => {
      kind = b.dataset.v; const k = KINDS.find((x) => x[0] === kind);
      p.querySelectorAll(".seg button").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
      p.querySelector('label[for="rp-msg"]').textContent = k[2]; msg.placeholder = k[3];
    }));
    p.querySelector("[data-again]").onclick = () => { p.querySelector(".rp-done").hidden = true; p.querySelector(".rp-body").hidden = false; msg.focus(); };
    p.onsubmit = async (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(p));
      if (!d.message || d.message.trim().length < 5) { out.textContent = "Write a little more so we can help."; out.className = "rp-out err"; msg.focus(); return; }
      send.disabled = true; out.textContent = "Sending…"; out.className = "rp-out";
      try {
        const r = await fetch("/api/report", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
          body: JSON.stringify({ ...d, kind, page: location.href, screen: `${innerWidth}x${innerHeight}`, errors: errs.slice() }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.message || "That didn't send. Please try again.");
        msg.value = ""; out.textContent = "";
        p.querySelector(".rp-body").hidden = true; p.querySelector(".rp-done").hidden = false; p.querySelector("[data-again]").focus();
      } catch (err) { out.textContent = err.message; out.className = "rp-out err"; }
      send.disabled = false;
    };
  }

  if (document.body) build(); else addEventListener("DOMContentLoaded", build);
})();
