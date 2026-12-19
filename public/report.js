// A Get help button on every page, just above Reading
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
  let signedIn = null, kind = KINDS[0][0], helpCall = null, conv = null;

  function build() {
    document.body.insertAdjacentHTML("beforeend", `
      <button id="rp-toggle" type="button" aria-expanded="false" aria-controls="rp-panel" title="Get help">${icon}<span>Get help</span></button>
      <form id="rp-panel" role="dialog" aria-modal="false" aria-labelledby="rp-title" tabindex="-1" novalidate hidden>
        <div class="rp-head"><div><h2 id="rp-title">Get help</h2><p class="rp-intro">Tell us what happened. It reaches us right away.</p></div><button type="button" class="rp-x" aria-label="Close Get help">&times;</button></div>
        <div class="rp-body">
          <section><h3>What do you need?</h3>
            <div class="seg" role="radiogroup" aria-label="What do you need?">${KINDS.map(([v, t], i) => `<button type="button" role="radio" data-v="${v}" aria-checked="${i === 0}">${t}</button>`).join("")}</div>
          </section>
          <section class="rp-talk" hidden><h3>Rather talk?</h3>
            <div class="rp-talkrow"><button type="button" class="b" id="rp-talkgo">Talk it through</button><span class="rp-now" hidden><span class="rp-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><span class="rp-state">Connecting</span></span></div>
            <p class="hint rp-tnote" role="status">Uses your microphone. You're talking to an AI, not a person. We get a transcript, not a recording. <a href="/privacy/#spoken-help">How we handle it</a></p>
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
      if (!on) { if (conv) conv.endSession(); t.focus(); return; }
      const a = document.getElementById("a11y-panel"); if (a && !a.hidden) a.querySelector(".a11y-x")?.click();
      msg.focus();
      if (signedIn === null) {
        try { signedIn = !!(await (await fetch("/api/signed-in", { credentials: "same-origin" })).json()).in; } catch { signedIn = false; }
        p.querySelector(".rp-email").hidden = signedIn;
        if (signedIn && navigator.mediaDevices) fetch("/api/help-call", { credentials: "same-origin" }).then((r) => r.json())
          .then((d) => { if (d.available) { p.querySelector(".rp-talk").hidden = false; talk(p); } }).catch(() => {});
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
          body: JSON.stringify({ ...d, kind, page: location.href, screen: `${innerWidth}x${innerHeight}`, errors: errs.slice(), help_call: helpCall }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.message || "That didn't send. Please try again.");
        msg.value = ""; out.textContent = "";
        if (helpCall) { helpCall = null; p.querySelector('label[for="rp-msg"]').textContent = KINDS.find((x) => x[0] === kind)[2]; p.querySelector(".rp-talk").hidden = false; }
        p.querySelector(".rp-body").hidden = true; p.querySelector(".rp-done").hidden = false; p.querySelector("[data-again]").focus();
      } catch (err) { out.textContent = err.message; out.className = "rp-out err"; }
      send.disabled = false;
    };
  }

  // The spoken option: ElevenLabs' browser library talks to the help agent; the site keeps the key.
  function talk(p) {
    const go = p.querySelector("#rp-talkgo"), nowEl = p.querySelector(".rp-now"), st = p.querySelector(".rp-state"), note = p.querySelector(".rp-tnote");
    const msg = p.querySelector("#rp-msg"), first = note.innerHTML;
    const say = (h, err) => { note.textContent = h; note.className = "hint rp-tnote" + (err ? " err" : ""); };
    const idle = (label) => { conv = null; nowEl.hidden = true; delete nowEl.dataset.mode; go.disabled = false; go.textContent = label; };
    const bars = [...nowEl.querySelectorAll(".rp-wave i")], calm = matchMedia("(prefers-reduced-motion: reduce)");
    function wave() {
      if (!conv) { bars.forEach((b) => b.style.removeProperty("--v")); return; }
      if (!calm.matches) {
        let v = 0; try { v = nowEl.dataset.mode === "speaking" ? conv.getOutputVolume() : conv.getInputVolume(); } catch {}
        v = Math.min(1, Math.sqrt(v || 0) * 1.6);
        bars.forEach((b, i) => b.style.setProperty("--v", (v * [0.55, 0.85, 1, 0.8, 0.6][i]).toFixed(3)));
      }
      requestAnimationFrame(wave);
    }
    async function finish(id, cid) {
      go.disabled = true; nowEl.hidden = false; delete nowEl.dataset.mode; st.textContent = "Writing it up"; say("This takes a few seconds.");
      for (let i = 0; i < 30; i++) {
        const r = await fetch(`/api/help-call/${id}/finish`, { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ conversation_id: cid }) });
        const d = await r.json().catch(() => ({}));
        if (r.status === 202) { await new Promise((ok) => setTimeout(ok, 2000)); continue; }
        if (!r.ok) { idle("Try again"); return say(d.message || "Something went wrong. Type it below instead.", true); }
        helpCall = id; msg.value = d.text || "";
        p.querySelector('label[for="rp-msg"]').textContent = "Check your list, then send";
        p.querySelector(".rp-talk").hidden = true; idle("Talk it through"); note.innerHTML = first; note.className = "hint rp-tnote";
        msg.focus(); msg.setSelectionRange(0, 0); msg.scrollTop = 0; return;
      }
      idle("Try again"); say("That took too long. Type it below instead.", true);
    }
    go.onclick = async () => {
      if (conv) { go.disabled = true; return conv.endSession(); }
      go.disabled = true; nowEl.hidden = false; st.textContent = "Connecting"; say("Allow the microphone when your browser asks.");
      let id = null;
      try {
        const r = await fetch("/api/help-call", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ page: location.href }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.message || "Talking isn't available right now. Type it below instead.");
        id = d.id;
        const { Conversation } = await import("https://cdn.jsdelivr.net/npm/@elevenlabs/client@1.42.1/+esm");
        let cid = null;
        const opts = {
          dynamicVariables: d.vars || undefined,
          clientTools: { show_done_button: () => { say("All set. Tap I'm done to see your list."); go.focus(); return "ok"; } },
          onConnect: ({ conversationId }) => { cid = conversationId; },
          onModeChange: ({ mode }) => { st.textContent = mode === "speaking" ? "Speaking" : "Listening"; nowEl.dataset.mode = mode; },
          onError: (m) => say(typeof m === "string" ? m : "The connection dropped.", true),
          onDisconnect: () => { if (!conv) return; const c = cid || conv.getId(); conv = null; if (c) finish(id, c); else idle("Talk it through"); },
        };
        // WebRTC first for its echo cancellation; the websocket link if WebRTC can't connect.
        const viaSocket = () => Conversation.startSession({ ...opts, signedUrl: d.signed_url });
        if (d.token) {
          try { conv = await Conversation.startSession({ ...opts, conversationToken: d.token, connectionType: "webrtc" }); }
          catch (e) { if (/permission|denied|notallowed/i.test(e.name + e.message)) throw e; cid = null; conv = await viaSocket(); }
        } else conv = await viaSocket();
        go.disabled = false; go.textContent = "I'm done"; st.textContent = "Listening"; nowEl.dataset.mode = "listening"; wave();
        say("Speak naturally. Tap I'm done whenever you've finished.");
      } catch (e) {
        const mic = /permission|denied|notallowed/i.test(e.name + e.message);
        idle("Talk it through");
        say(mic ? "The microphone is blocked. Allow it in your settings, or type it below." : e.message, true);
      }
    };
  }

  if (document.body) build(); else addEventListener("DOMContentLoaded", build);
})();
