/* Seasons, light and moon. Everything is worked out in the browser from the visitor's own clock and time zone:
   nothing is asked, sent or stored. The control lets anyone preview dawn, noon, dusk and night and the four seasons. */
(function () {
  var root = document.documentElement;
  var SOUTH = /^(Australia|Antarctica)\/|^Pacific\/(Auckland|Chatham|Fiji)|^America\/(Sao_Paulo|Argentina|Buenos_Aires|Santiago|Montevideo|Asuncion|La_Paz|Lima)|^Africa\/(Johannesburg|Maputo|Harare|Lusaka|Windhoek|Gaborone)|^Indian\/(Mauritius|Reunion)/;
  var tz = ""; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) {}
  var south = SOUTH.test(tz);
  var pin = { season: null, tod: null };

  function seasonOf(d) {
    // astronomical seasons (equinoxes and solstices, to the day)
    var m = d.getMonth() + 1, day = d.getDate(), k = m * 100 + day, s;
    if (k >= 320 && k < 621) s = "spring"; else if (k >= 621 && k < 922) s = "summer"; else if (k >= 922 && k < 1221) s = "autumn"; else s = "winter";
    if (south) s = { spring: "autumn", summer: "winter", autumn: "spring", winter: "summer" }[s];
    return s;
  }
  function todOf(d) { var h = d.getHours() + d.getMinutes() / 60; return h >= 5 && h < 9 ? "dawn" : h >= 9 && h < 16.5 ? "noon" : h >= 16.5 && h < 20 ? "dusk" : "night"; }
  var NAME = { spring: "Spring", summer: "Summer", autumn: "Autumn", winter: "Winter", dawn: "Dawn", noon: "Noon", dusk: "Dusk", night: "Night" };

  function draw() {
    var now = new Date();
    var s = pin.season || seasonOf(now), t = pin.tod || todOf(now);
    root.dataset.season = s; root.dataset.tod = t;
    var m = window.SH.moon(now), mp = window.SH.moonPath(m.phase, south, 20, 64, 60);
    var day = Math.floor(m.age);
    document.querySelectorAll(".watch").forEach(function (w) {
      var lit = w.querySelector(".moon-lit");
      // The homepage film link also uses the .watch class but has no moon.
      if (!lit) return;
      lit.setAttribute("d", mp.d);
      lit.setAttribute("transform", mp.flip ? "translate(128,0) scale(-1,1)" : "");
      w.querySelectorAll(".wd").forEach(function (c) { c.classList.toggle("on", +c.dataset.d <= day); c.classList.toggle("now", +c.dataset.d === day); });
    });
    var line = window.SH.moonLine ? window.SH.moonLine(m, now) : m.name + ", day " + (day + 1) + " of 30";
    document.querySelectorAll("[data-moon]").forEach(function (el) { el.textContent = line; });
    document.querySelectorAll("[data-now]").forEach(function (el) { el.textContent = NAME[s] + " · " + NAME[t]; });
    document.querySelectorAll(".clock [data-set]").forEach(function (b) {
      var k = b.dataset.set, v = b.dataset.v, cur = k === "season" ? s : t, pinned = pin[k] !== null;
      b.setAttribute("aria-pressed", String(v === cur && (pinned || v === cur)));
    });
    document.querySelectorAll(".clock [data-live]").forEach(function (b) { b.setAttribute("aria-pressed", String(!pin.season && !pin.tod)); });
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest(".clock [data-set], .clock [data-live], [data-clock-toggle]");
    if (!b) return;
    if (b.hasAttribute("data-clock-toggle")) {
      var c = document.getElementById(b.getAttribute("aria-controls")); var open = b.getAttribute("aria-expanded") !== "true";
      b.setAttribute("aria-expanded", String(open)); c.hidden = !open; return;
    }
    if (b.hasAttribute("data-live")) { pin.season = null; pin.tod = null; }
    else pin[b.dataset.set] = b.dataset.v;
    draw();
  });

  draw();
  var clockTimer = setInterval(draw, 60000);
  window.SHdraw = draw;
})();
