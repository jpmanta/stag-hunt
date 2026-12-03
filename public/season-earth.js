/* Dec 2: the season wheel follows the real sun.
   The hand points to where the sun is on its yearly path (its ecliptic longitude, worked out from the date
   with the standard low-precision formula, good to about a hundredth of a degree), so it crosses the
   solstices and equinoxes at the right moment and moves a little every day.
   The visitor's hemisphere comes from the time zone their browser already reports (for example
   "Australia/Sydney"). Nothing is asked, sent or stored, and there are no cookies.
   Places near the equator, or a time zone we don't know, get the northern view.
   The wheel is fixed: winter at the top, spring right, summer bottom, fall left. */
(function () {
  var SOUTH = /^(Australia|Antarctica)\/|^Pacific\/(Auckland|Chatham|Fiji|Tongatapu|Apia|Noumea|Efate|Tahiti|Rarotonga|Port_Moresby|Guadalcanal|Norfolk|Niue|Pago_Pago|Gambier|Marquesas|Pitcairn|Easter|Galapagos)$|^America\/(Sao_Paulo|Argentina\/.*|Buenos_Aires|Cordoba|Mendoza|Santiago|Punta_Arenas|Montevideo|Asuncion|La_Paz|Lima|Bahia|Recife|Fortaleza|Belem|Maceio|Cuiaba|Campo_Grande|Porto_Velho|Rio_Branco|Manaus|Araguaina|Santarem|Noronha|Eirunepe|Boa_Vista_X)$|^Africa\/(Johannesburg|Maputo|Harare|Lusaka|Windhoek|Gaborone|Maseru|Mbabane|Lubumbashi|Luanda|Kinshasa|Dar_es_Salaam|Blantyre|Bujumbura|Kigali)$|^Indian\/(Mauritius|Reunion|Antananarivo|Mayotte|Comoro|Kerguelen|Chagos|Cocos|Christmas)$|^Asia\/(Jakarta|Makassar|Jayapura|Dili)$|^Atlantic\/(St_Helena|Stanley|South_Georgia)$/;
  function hemisphere() {
    try {
      var q = /[?&]hemi=(n|s)\b/.exec(location.search); if (q) return q[1];
      var tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      return SOUTH.test(tz) ? "s" : "n";
    } catch (e) { return "n"; }
  }
  function sunLongitude(d) {
    var n = d.getTime() / 86400000 + 2440587.5 - 2451545.0, r = Math.PI / 180;
    var L = 280.460 + 0.9856474 * n, g = (357.528 + 0.9856003 * n) * r;
    var lam = L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g);
    return ((lam % 360) + 360) % 360;
  }
  window.earthSeason = function (now) {
    var d = now || new Date(), h = hemisphere(), lam = sunLongitude(d);
    var midWinter = h === "s" ? 135 : 315;               /* where the sun sits in the middle of winter */
    var angle = ((lam - midWinter) % 360 + 360) % 360;   /* 0 = middle of winter, clockwise */
    var a = (angle + 45) % 360, i = Math.floor(a / 90), f = (a - 90 * i) / 90;
    var name = ["Winter", "Spring", "Summer", "Fall"][i];
    var mid = new Date(d.getTime() + (0.5 - f) * 91.3106 * 86400000);
    return { i: i, f: f, name: name, year: mid.getFullYear(), angle: angle, hemi: h, deg: -angle };
  };
})();

/* Dec 2: day and night on the wheel's face. It is light by day and navy by night, fading through dawn and
   dusk, from the sun's height for the visitor. We only know their time zone, not where they are, so it
   assumes a latitude of 40 degrees in their hemisphere and reads the clock as local sun time (summer time
   taken off). Close enough to put dawn and dusk within about an hour. */
(function () {
  function mix(a, b, t) {
    var p = function (h, k) { return parseInt(h.slice(1 + 2 * k, 3 + 2 * k), 16); };
    var c = [0, 1, 2].map(function (k) { return Math.round(p(a, k) + (p(b, k) - p(a, k)) * t); });
    return "#" + c.map(function (v) { return ("0" + v.toString(16)).slice(-2); }).join("");
  }
  window.skyLight = function (d, hemi, lam) {
    var r = Math.PI / 180, y = d.getFullYear();
    var std = Math.max(new Date(y, 0, 1).getTimezoneOffset(), new Date(y, 6, 1).getTimezoneOffset());
    var hour = d.getHours() + d.getMinutes() / 60 - (std - d.getTimezoneOffset()) / 60;
    var dec = Math.asin(Math.sin(23.44 * r) * Math.sin(lam * r));
    var lat = (hemi === "s" ? -40 : 40) * r, H = (hour - 12) * 15 * r;
    var el = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H)) / r;
    var t = Math.min(1, Math.max(0, (el + 10) / 18));      /* night below -10 degrees, full day above 8 */
    return t * t * (3 - 2 * t);
  };
  function stops(list, t) {          /* colour along several stops, t from 0 to 1 */
    for (var k = 1; k < list.length; k++) if (t <= list[k][0]) {
      var a = list[k - 1], b = list[k]; return mix(a[1], b[1], (t - a[0]) / (b[0] - a[0]));
    }
    return list[list.length - 1][1];
  }
  window.skyPaint = function (svg, t) {
    if (!svg) return;
    var q = /[?&]sky=(\d+(\.\d+)?)/.exec(location.search); if (q) t = Math.min(1, +q[1]);
    /* Dec 3: no muddy middle. Before, dusk faded the face through gray while the pictures faded too, so both
       went gray together and the wheel was hard to read. Now the face is navy (deepening to twilight blue)
       until the sun is about up, then cream, and the pictures flip with it so they always stand out. */
    var day = t >= 0.5;
    svg.style.setProperty("--face", day ? mix("#EFE3C6", "#FAF6EC", (t - 0.5) / 0.5) : mix("#14244A", "#2C3F6E", t / 0.5));
    svg.style.setProperty("--ic", day ? "#14244A" : "#D8BE86");
    svg.style.setProperty("--ic-w", day ? "#14244A" : "#FAF9F6");
    svg.style.setProperty("--hand", day ? "#9A7B3F" : "#D8BE86");
    svg.style.setProperty("--stars", (0.6 * (1 - Math.min(1, t / 0.5))).toFixed(2));
  };
  var base = window.earthSeason;
  window.earthSeason = function (now) {
    var d = now || new Date(), s = base(d);
    var n = d.getTime() / 86400000 + 2440587.5 - 2451545.0, r = Math.PI / 180;
    var lam = 280.460 + 0.9856474 * n + 1.915 * Math.sin((357.528 + 0.9856003 * n) * r) + 0.020 * Math.sin(2 * (357.528 + 0.9856003 * n) * r);
    s.light = window.skyLight(d, s.hemi, ((lam % 360) + 360) % 360);
    return s;
  };
})();
