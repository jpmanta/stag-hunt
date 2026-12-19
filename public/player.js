// On-theme controls for every video: play, time, seek, captions, sound, full screen and 1x / 2x / 3x.
// Captions follow the reader's language. The speed and language choices carry across videos and visits.
(function () {
  var RATES = [1, 2, 3], KEY = "sh-video-speed";
  var rate = 1;
  try { rate = Number(localStorage.getItem(KEY)) || 1; } catch (e) {}
  if (RATES.indexOf(rate) < 0) rate = 1;
  var groups = [];
  var NS = "http://www.w3.org/2000/svg";
  var ICONS = {
    play: "M5.8 4.2c0-.9 1-1.5 1.8-1l11.4 7.3c.7.5.7 1.5 0 2L7.6 19.8c-.8.5-1.8-.1-1.8-1z",
    pause: "M7 4.5h3.2v15H7zM13.8 4.5H17v15h-3.2z",
    sound: "M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11",
    muted: "M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9.5l5 5M20.5 9.5l-5 5",
    full: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"
  };

  function icon(name) {
    var s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 24 24");
    s.setAttribute("aria-hidden", "true");
    s.setAttribute("focusable", "false");
    var p = document.createElementNS(NS, "path");
    p.setAttribute("d", ICONS[name]);
    s.appendChild(p);
    s.dataset.icon = name;
    return s;
  }
  function swap(btn, name) { btn.replaceChild(icon(name), btn.firstChild); }
  function button(cls, label, name) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = cls;
    b.setAttribute("aria-label", label);
    b.appendChild(name ? icon(name) : document.createTextNode(""));
    return b;
  }
  function clock(t) {
    t = Math.max(0, Math.floor(t || 0));
    return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
  }

  function paint() {
    groups.forEach(function (g) {
      [].forEach.call(g.querySelectorAll("button"), function (b) { b.setAttribute("aria-pressed", Number(b.dataset.rate) === rate ? "true" : "false"); });
    });
  }
  function apply(v) { v.defaultPlaybackRate = rate; v.playbackRate = rate; }
  function set(r) {
    rate = r;
    try { localStorage.setItem(KEY, String(r)); } catch (e) {}
    [].forEach.call(document.querySelectorAll("video[data-speed]"), apply);
    paint();
  }
  function speeds() {
    var g = document.createElement("div");
    g.className = "vspeed";
    g.setAttribute("role", "group");
    g.setAttribute("aria-label", "Playback speed");
    RATES.forEach(function (r) {
      var b = document.createElement("button");
      b.type = "button";
      b.dataset.rate = r;
      b.textContent = r + "×";
      b.setAttribute("aria-label", r === 1 ? "Normal speed" : r + " times speed");
      b.addEventListener("click", function () { set(r); });
      g.appendChild(b);
    });
    groups.push(g);
    return g;
  }

  // Captions follow the site language (Reading help > Language). Another language swaps the English track for one
  // the server translates from it (/api/captions); English, or a failed translation, puts the English one back.
  function siteLang() {
    try { return (JSON.parse(localStorage.getItem("sh-a11y")) || {}).lang || "en"; } catch (e) { return "en"; }
  }
  function langName(code) {
    try { return new Intl.DisplayNames([code], { type: "language" }).of(code); } catch (e) { return code; }
  }
  function swapTrack(old, src, lang, label, showing) {
    var t = document.createElement("track");
    [].forEach.call(old.attributes, function (a) { t.setAttribute(a.name, a.value); });
    t.src = src; t.srclang = lang; t.label = label;
    old.replaceWith(t);
    if (showing) t.track.mode = "showing";
    return t;
  }
  function captions(v, lang) {
    var el = v.querySelector("track[kind=captions]");
    if (!el) return;
    if (!el.dataset.en) el.dataset.en = el.getAttribute("src");
    var en = el.dataset.en, want = lang === "en" ? en : null;
    if (!want) {
      var u = new URL(en, location.href);
      want = "/api/captions" + u.pathname + "?lang=" + encodeURIComponent(lang) + "&v=" + encodeURIComponent(u.searchParams.get("v") || "");
    }
    if (el.getAttribute("src") === want) return;
    var showing = el.track && el.track.mode === "showing";
    if (lang === "en") { swapTrack(el, en, "en", "English", showing); return; }
    var t = swapTrack(el, want, lang, langName(lang), true);
    t.addEventListener("error", function () { if (t.isConnected) swapTrack(t, en, "en", "English", true); });
  }
  document.addEventListener("sh-lang", function (e) {
    [].forEach.call(document.querySelectorAll("video[data-speed]"), function (v) { captions(v, e.detail || "en"); });
  });

  // One play mark on every video: the hare in a gold-ringed disc, the same as on Pricing.
  var HARE = '<svg class="hare" viewBox="-22.65 -22.65 45.3 45.3" aria-hidden="true" focusable="false"><circle r="22" fill="#fff" stroke="#2E5941" stroke-width="1.3"/><circle r="22" fill="url(#sh-hare-gloss)"/><circle r="18.7" fill="none" stroke="#b89a5e" stroke-width=".6"/><g transform="scale(0.3564) translate(-51.5 -50)"><path d="M33.2 41.2 C36 31.4 42 22.4 50.2 16 C52.2 14.8 53.8 16.6 52.6 18.8 C46.8 25 41.8 33 38.8 43.2 Z" fill="#2E5941"/><path d="M15.5 47.5 C16.4 43 20.6 39.6 26 38.8 C28.4 38.5 30.6 38.6 32.4 39.2 C37.2 40.6 40.4 43.6 42.6 47.6 C46.6 52.2 52.6 54.4 60.4 54.4 C72.6 54.4 82.4 61.4 85.4 71.2 C87.4 78.2 84.2 84.4 77.4 86.4 C76 86.8 74.6 87 73 87 L40.6 87 C36.6 87 34.4 85 35.2 82 C36 77.4 35.2 72.4 32.4 67.6 C29.8 63 27.4 59.2 25 57 C21 55.6 17.4 53 16 50.2 Z" fill="#2E4A3A"/><path d="M28.6 40.2 C28.4 30 31.6 20.2 37.8 12 C39.6 10.2 41.8 11.2 41 13.8 C37.2 21.8 35.2 30.8 35.4 41.2 Z" fill="#2E4A3A"/><circle cx="85.6" cy="68" r="4.6" fill="#2E4A3A"/><path d="M61 86.4 C58.4 77.6 64.4 68.2 75.8 68.6" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".55"/><circle cx="23.4" cy="45.2" r="1.7" fill="#fff"/></g></svg>';
  function gloss() {
    if (document.getElementById("sh-hare-gloss")) return;
    var d = document.createElement("div");
    d.innerHTML = '<svg width="0" height="0" aria-hidden="true" focusable="false" style="position:absolute"><defs><radialGradient id="sh-hare-gloss" cx=".32" cy=".28" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".06"/></radialGradient></defs></svg>';
    document.body.appendChild(d.firstChild);
  }
  function hareMarks(root) {
    if (!root.querySelectorAll) return;
    [].forEach.call(root.querySelectorAll(".wtplay-dot:not(.hare-on), .vid .pl:not(.hare-on)"), function (el) {
      el.innerHTML = HARE;
      el.classList.add("hare-on");
      gloss();
    });
  }
  // A video with no big play button of its own gets the hare over it until it plays.
  function hareButton(v) {
    var host = v.parentNode;
    if (!host || !host.classList || !host.classList.contains("wtvid") || host.querySelector(".wtplay, .xv-play")) return;
    var wrap = document.createElement("div");
    wrap.className = "vhold";
    wrap.style.maxWidth = getComputedStyle(v).maxWidth;
    host.insertBefore(wrap, v);
    wrap.appendChild(v);
    var b = document.createElement("button");
    b.type = "button";
    b.className = "vb-hare";
    b.setAttribute("aria-label", "Play");
    b.innerHTML = HARE;
    gloss();
    b.hidden = !v.paused;
    wrap.appendChild(b);
    b.addEventListener("click", function () { v.play().catch(function () {}); });
    v.addEventListener("play", function () { b.hidden = true; });
    v.addEventListener("ended", function () { b.hidden = false; });
  }

  function attach(v) {
    if (v.dataset.speed) return;
    v.dataset.speed = "1";
    v.controls = false;
    hareButton(v);
    // Some page scripts turn the browser bar back on after the first play.
    new MutationObserver(function () { if (v.hasAttribute("controls") && !fullscreen()) v.controls = false; })
      .observe(v, { attributes: true, attributeFilter: ["controls"] });
    apply(v);
    // Browsers reset the rate when a new source loads.
    v.addEventListener("loadedmetadata", function () { apply(v); });
    var lang = siteLang();
    if (lang !== "en") captions(v, lang);

    var bar = document.createElement("div");
    bar.className = "vbar";
    var play = button("vb-play", "Play", "play");
    var time = document.createElement("span");
    time.className = "vb-time";
    time.textContent = "0:00";
    var seek = document.createElement("input");
    seek.type = "range";
    seek.className = "vb-seek";
    seek.min = 0; seek.max = 1000; seek.step = 1; seek.value = 0;
    seek.setAttribute("aria-label", "Seek");
    var cc = button("vb-cc", "Captions");
    cc.textContent = "CC";
    var mute = button("vb-mute", "Mute", "sound");
    var full = button("vb-full", "Full screen", "full");
    bar.appendChild(play);
    bar.appendChild(time);
    bar.appendChild(seek);
    if (v.querySelector("track")) bar.appendChild(cc); else cc = null;
    bar.appendChild(mute);
    bar.appendChild(full);
    bar.appendChild(speeds());

    function sync() {
      var on = !v.paused && !v.ended;
      swap(play, on ? "pause" : "play");
      play.setAttribute("aria-label", on ? "Pause" : "Play");
      bar.classList.toggle("on", on);
    }
    function tick() {
      var d = v.duration || 0;
      time.textContent = clock(v.currentTime) + (d ? " / " + clock(d) : "");
      if (!seek.matches(":active")) seek.value = d ? Math.round(v.currentTime / d * 1000) : 0;
      seek.style.setProperty("--p", (seek.value / 10) + "%");
    }
    function track() { var el = v.querySelector("track[kind=captions]"); return el && el.track; }
    function capsOn() { var t = track(); return !!t && t.mode === "showing"; }
    function paintCC() { if (cc) cc.setAttribute("aria-pressed", capsOn() ? "true" : "false"); }
    function toggle() {
      if (v.paused || v.ended) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
      else v.pause();
    }

    play.addEventListener("click", toggle);
    v.addEventListener("click", function (e) { if (!e.defaultPrevented) toggle(); });
    v.addEventListener("play", sync);
    v.addEventListener("pause", sync);
    v.addEventListener("ended", sync);
    v.addEventListener("timeupdate", tick);
    v.addEventListener("durationchange", tick);
    seek.addEventListener("input", function () {
      if (v.duration) v.currentTime = seek.value / 1000 * v.duration;
      seek.style.setProperty("--p", (seek.value / 10) + "%");
    });
    if (cc) {
      cc.addEventListener("click", function () {
        var t = track();
        if (t) t.mode = capsOn() ? "hidden" : "showing";
        paintCC();
      });
      if (v.textTracks) v.textTracks.addEventListener("change", paintCC);
    }
    mute.addEventListener("click", function () { v.muted = !v.muted; });
    v.addEventListener("volumechange", function () {
      swap(mute, v.muted ? "muted" : "sound");
      mute.setAttribute("aria-label", v.muted ? "Unmute" : "Mute");
    });
    full.addEventListener("click", function () {
      if (v.requestFullscreen) v.requestFullscreen().catch(function () {});
      else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen();
    });
    // In full screen the bar is out of reach, so the browser's own controls stand in.
    document.addEventListener("fullscreenchange", function () { v.controls = document.fullscreenElement === v; });

    var box = v.closest(".vf, .wtbox, .vhold") || v;
    box.insertAdjacentElement("afterend", bar);
    sync(); tick(); paintCC(); paint();
  }
  function fullscreen() { return !!document.fullscreenElement; }

  function scan(root) {
    if (root.tagName === "VIDEO") attach(root);
    else if (root.querySelectorAll) [].forEach.call(root.querySelectorAll("video"), attach);
    hareMarks(root);
  }
  scan(document);
  new MutationObserver(function (list) {
    list.forEach(function (m) { [].forEach.call(m.addedNodes, function (n) { if (n.nodeType === 1) scan(n); }); });
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
