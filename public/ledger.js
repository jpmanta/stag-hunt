/* ledger.js: sets the season and the time of day on <html> for ledger.css, from the visitor's own clock and time zone.
   Nothing is asked, sent or stored. Seasons are astronomical; the southern hemisphere is read from the time zone. */
(function () {
  var root = document.documentElement;
  var SOUTH = /^(Australia|Antarctica)\/|^Pacific\/(Auckland|Chatham|Fiji)|^America\/(Sao_Paulo|Argentina|Buenos_Aires|Santiago|Montevideo|Asuncion|La_Paz|Lima)|^Africa\/(Johannesburg|Maputo|Harare|Lusaka|Windhoek|Gaborone)|^Indian\/(Mauritius|Reunion)/;
  var tz = ""; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) {}
  var south = SOUTH.test(tz);
  function set() {
    var d = new Date(), k = (d.getMonth() + 1) * 100 + d.getDate(), s, h = d.getHours() + d.getMinutes() / 60;
    s = k >= 320 && k < 621 ? "spring" : k >= 621 && k < 922 ? "summer" : k >= 922 && k < 1221 ? "autumn" : "winter";
    if (south) s = { spring: "autumn", summer: "winter", autumn: "spring", winter: "summer" }[s];
    if (!root.hasAttribute("data-pin-season")) root.dataset.season = s;
    if (!root.hasAttribute("data-pin-tod")) root.dataset.tod = h >= 5 && h < 9 ? "dawn" : h >= 9 && h < 16.5 ? "noon" : h >= 16.5 && h < 20 ? "dusk" : "night";
  }
  set(); setInterval(set, 60000);
})();

/* The cave drawing band above each page's footer: the motto, drawn. As it scrolls into view the archers close on the stag.
   The Watchman beside it shows tonight's real moon (or the sun by day). Pages that already show the drawing opt out with data-no-band on <body>. */
(function () {
  function run() {
    var SH = window.SH, b = document.body, foot = document.querySelector("footer.forestfoot") || document.querySelector("body > footer");
    if (!SH || !foot || !b.classList.contains("home") || b.hasAttribute("data-no-band")) return;
    var band = document.createElement("section");
    band.className = "lg-band"; band.setAttribute("aria-label", "Alone, we catch hares. Together, we catch the stag.");
    band.innerHTML = '<div class="lg-in"><p class="lg-motto">Alone, we catch hares. <em>Together, we catch the stag.</em></p>' + SH.cave() +
      '<div class="lg-watch">' + SH.watch() + '<p class="lg-moon" data-moon></p></div></div>';
    foot.parentNode.insertBefore(band, foot);
    var tz = ""; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) {}
    var south = /^(Australia|Antarctica)\/|^Pacific\/(Auckland|Chatham|Fiji)|^America\/(Sao_Paulo|Argentina|Buenos_Aires|Santiago|Montevideo|Asuncion|La_Paz|Lima)|^Africa\/(Johannesburg|Maputo|Harare|Lusaka|Windhoek|Gaborone)|^Indian\/(Mauritius|Reunion)/.test(tz);
    function moon() {
      var m = SH.moon(new Date()), mp = SH.moonPath(m.phase, south, 20, 64, 60), day = Math.floor(m.age);
      band.querySelectorAll(".watch").forEach(function (w) { var lit = w.querySelector(".moon-lit"); lit.setAttribute("d", mp.d); lit.setAttribute("transform", mp.flip ? "translate(128,0) scale(-1,1)" : "");
        w.querySelectorAll(".wd").forEach(function (c) { c.classList.toggle("on", +c.dataset.d <= day); c.classList.toggle("now", +c.dataset.d === day); }); });
      band.querySelector("[data-moon]").textContent = SH.moonLine ? SH.moonLine(m, new Date()) : m.name + ", day " + (day + 1) + " of 30";
    }
    moon(); setInterval(moon, 600000);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    document.documentElement.classList.add("lg-mo");
    var tick = false, svg = band.querySelector(".cave");
    function story() { tick = false; var r = svg.getBoundingClientRect(), h = innerHeight;
      var t = Math.min(1, Math.max(0, (h * .95 - r.top) / (h * .5))); t = t * t * (3 - 2 * t);
      band.style.setProperty("--p", t.toFixed(3)); band.classList.toggle("held", t > .97); }
    addEventListener("scroll", function () { if (!tick) { tick = true; requestAnimationFrame(story); } }, { passive: true });
    addEventListener("resize", story); story();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run); else run();
})();
