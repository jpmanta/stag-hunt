// 1x / 2x / 3x on every video. The choice carries across videos and visits.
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

  function attach(v) {
    if (v.dataset.speed) return;
    v.dataset.speed = "1";
    apply(v);
    // Browsers reset the rate when a new source loads.
    v.addEventListener("loadedmetadata", function () { apply(v); });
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
