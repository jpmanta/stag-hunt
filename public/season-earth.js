/* Dec 2: the season on Earth today (northern hemisphere), for the moon-phase dials.
   Seasons start at the solstices and equinoxes: spring Mar 20, summer Jun 21, fall Sep 22, winter Dec 21.
   The dial turns a little every day, like a watch's moon phase: a season's picture rises on one side,
   sits at the top in the middle of the season, and sets on the other side as the next one rises.
   Winter that starts in December carries the next year's number (Winter 2027 runs Dec 21, 2026 to Mar 20, 2027). */
window.earthSeason = function (now) {
  var d = now || new Date(), y = d.getFullYear();
  var starts = [
    [new Date(y - 1, 11, 21), 0], [new Date(y, 2, 20), 1], [new Date(y, 5, 21), 2],
    [new Date(y, 8, 22), 3], [new Date(y, 11, 21), 0], [new Date(y + 1, 2, 20), 1]
  ];
  for (var k = 0; k < starts.length - 1; k++) {
    var a = starts[k][0], b = starts[k + 1][0];
    if (d >= a && d < b) {
      var i = starts[k][1], f = (d - a) / (b - a);
      var name = ["Winter", "Spring", "Summer", "Fall"][i];
      var year = i === 0 ? a.getFullYear() + (a.getMonth() === 11 ? 1 : 0) : y;
      return { i: i, f: f, name: name, year: year, deg: -90 * (i + f - 0.5) };
    }
  }
};
