// 1x / 2x / 3x on every video, and captions in the reader's language. Both choices carry across videos and visits.
(function () {
  var RATES = [1, 2, 3], KEY = "sh-video-speed";
  var rate = 1;
  try { rate = Number(localStorage.getItem(KEY)) || 1; } catch (e) {}
  if (RATES.indexOf(rate) < 0) rate = 1;
  var groups = [];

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

  function group() {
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

  function attach(v) {
    if (v.dataset.speed) return;
    v.dataset.speed = "1";
    apply(v);
    // Browsers reset the rate when a new source loads.
    v.addEventListener("loadedmetadata", function () { apply(v); });
    var lang = siteLang();
    if (lang !== "en") captions(v, lang);
    var g = group(), bar = v.closest("dialog.film") && v.closest("dialog.film").querySelector(".fbar");
    if (bar) bar.insertBefore(g, bar.querySelector("[data-cc]") || bar.firstChild.nextSibling);
    else {
      var row = document.createElement("div");
      row.className = "vspeed-row";
      row.appendChild(g);
      var box = v.closest(".vf, .wtbox") || v;
      box.insertAdjacentElement("afterend", row);
    }
    paint();
  }

  function scan(root) {
    if (root.tagName === "VIDEO") attach(root);
    else if (root.querySelectorAll) [].forEach.call(root.querySelectorAll("video"), attach);
  }
  scan(document);
  new MutationObserver(function (list) {
    list.forEach(function (m) { [].forEach.call(m.addedNodes, function (n) { if (n.nodeType === 1) scan(n); }); });
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
