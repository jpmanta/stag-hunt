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
