// Guided page tours, shared by the app and the homepage.
// A dimmed page, a gold-edged lit box around the part being explained, and one card. No cursor.
// Steps: { at, box?, t, d, v? }. "at" is a list of selectors; "ph:Title" means the panel whose heading reads Title.
// "v" names a recorded line in /voice/tour/. When the voice is on, each line plays as its step opens and the
// tour moves on by itself when the line ends. The card always shows the same words, so it doubles as captions.
(function () {
  "use strict";
  const VOICE_BASE = "/voice/tour/";
  const MUTE_KEY = "sh_tour_mute";
  const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} },
  };

  const find = (q) => {
    for (let s of q.split(",")) {
      s = s.trim();
      const all = s.startsWith("ph:")
        ? [...document.querySelectorAll(".panel")].filter((p) => p.querySelector(":scope > .ph h3")?.textContent.trim() === s.slice(3))
        : [...document.querySelectorAll(s)];
      const e = all.find((x) => x.offsetParent || getComputedStyle(x).position === "fixed");
      if (e && e.getBoundingClientRect().height > 0) return e;
    }
    return null;
  };

  // opts: key (localStorage key set when the tour ends), end (a closing step shown until endKey is set),
  // speak (start with the voice on; needs a tap, since browsers block sound until one), root (where the overlay goes)
  function runTour(steps, opts = {}) {
    if (document.querySelector(".tour")) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.hasAttribute("data-a11y-calm");
    const shown = steps.filter((s) => find(s.at));
    if (shown.length < 2) return;   // only the page title: nothing worth a tour on this page right now
    if (opts.end && !store.get(opts.endKey) && find(opts.end.at)) shown.push(opts.end);
    const hasVoice = shown.some((s) => s.v);
    let voiceOn = hasVoice && !!opts.speak && !store.get(MUTE_KEY);

    const o = document.createElement("div");
    o.className = "tour"; o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true"); o.setAttribute("aria-labelledby", "tour-t");
    o.innerHTML = `<div class="tour-spot"></div>
      <div class="tour-card out"><div class="tour-top"><span class="tour-n small faint"></span>${hasVoice ? '<button type="button" class="tour-voice link small" data-k="voice"></button>' : ""}</div>
        <h3 id="tour-t"></h3><p></p>${hasVoice ? '<div class="tour-ai small faint">AI clone of Jonathan\'s voice</div>' : ""}
        <div class="row between"><button type="button" class="link small" data-k="skip">Skip tour</button>
          <span class="row"><button type="button" class="btn ghost sm" data-k="back">Back</button><button type="button" class="btn sm" data-k="next">Next</button></span></div></div>`;
    (opts.root || document.getElementById("app") || document.body).appendChild(o);
    const spot = o.querySelector(".tour-spot"), card = o.querySelector(".tour-card");
    const audio = hasVoice ? new Audio() : null;
    if (audio) audio.preload = "auto";
    const PAD = 8, GAP = 14, M = 12;
    let i = 0, cur = null, anim = 0, frame = 0, done = false, nextT = 0;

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

    const voiceBtn = card.querySelector("[data-k=voice]");
    const paintVoice = () => {
      if (!voiceBtn) return;
      voiceBtn.textContent = voiceOn ? "Mute voice" : "Turn on voice";
      voiceBtn.setAttribute("aria-pressed", String(voiceOn));
      card.querySelector(".tour-ai").hidden = !voiceOn;
    };
    const hush = () => { clearTimeout(nextT); if (audio) { audio.onended = null; audio.pause(); } };
    const speak = () => {
      hush();
      const s = shown[i];
      if (!voiceOn || !s.v) return;
      audio.src = VOICE_BASE + s.v + ".mp3";
      // The tour moves on by itself once the line ends, except on the last step, which waits for Done
      audio.onended = () => { if (!done && i < shown.length - 1) nextT = setTimeout(() => step(1), 650); };
      audio.play().catch(() => { voiceOn = false; paintVoice(); });
    };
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
      hush();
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
        const finish = () => { const L = layout(s) || F; put(L.r); putCard(L.c); card.classList.remove("out"); if (!first && !calm) land(); anim = 0; speak(); };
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
      if (done) return; done = true; cancelAnimationFrame(frame); hush();
      if (opts.key) store.set(opts.key, "1");
      if (opts.endKey && shown.includes(opts.end)) store.set(opts.endKey, "1");
      removeEventListener("resize", resized); removeEventListener("scroll", follow, true); removeEventListener("keydown", keys); removeEventListener("hashchange", end);
      o.classList.add("bye"); setTimeout(() => o.remove(), calm ? 0 : 200);
    };
    const step = (d) => { if (i + d >= shown.length) return end(); if (i + d < 0) return; i += d; show(); };
    const toggleVoice = () => {
      voiceOn = !voiceOn; store.set(MUTE_KEY, voiceOn ? null : "1"); paintVoice();
      voiceOn ? speak() : hush();
    };
    const keys = (e) => { if (e.key === "Escape") end(); else if (e.key === "ArrowRight") step(1); else if (e.key === "ArrowLeft") step(-1); };
    o.addEventListener("click", (e) => {
      const k = e.target.closest("[data-k]")?.dataset.k;
      if (k === "skip") end(); else if (k === "next") step(1); else if (k === "back") step(-1); else if (k === "voice") toggleVoice();
    });
    addEventListener("resize", resized); addEventListener("scroll", follow, true); addEventListener("keydown", keys); addEventListener("hashchange", end);
    paintVoice();
    show();
  }

  window.runTour = runTour;
})();
