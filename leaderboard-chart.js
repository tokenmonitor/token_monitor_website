/* Pure leaderboard chart math: daily series with gaps filled and a smooth
 * monotone curve through them. Works in the browser (window.TokenMonChart)
 * and in node (module.exports). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TokenMonChart = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var DAY_MS = 86400000;
  var iso = function (ms) { return new Date(ms).toISOString().slice(0, 10); };
  var utc = function (day) { return Date.parse(day + "T00:00:00Z"); };

  // One entry per UTC date from `from` to `to`, zero where nothing was
  // reported. With `trim`, the series starts at the first reported date
  // (for "All time", which otherwise begins in 1970).
  function fill(rows, from, to, trim) {
    var byDay = {};
    var first = null;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (r.day < from || r.day > to) continue;
      byDay[r.day] = { tokens: Number(r.tokens) || 0, ids: Number(r.ids) || 0 };
      if (first === null || r.day < first) first = r.day;
    }
    var start = trim && first !== null ? first : from;
    var out = [];
    for (var t = utc(start), end = utc(to); t <= end; t += DAY_MS) {
      var day = iso(t);
      var hit = byDay[day];
      out.push({ day: day, tokens: hit ? hit.tokens : 0, ids: hit ? hit.ids : 0 });
    }
    return out;
  }

  // Community figures for a filled series: all tokens, the largest daily
  // total and the number of dates with usage.
  function totals(series) {
    return series.reduce(function (t, r) {
      return { tokens: t.tokens + r.tokens, peak: Math.max(t.peak, r.tokens), days: t.days + (r.tokens > 0 ? 1 : 0) };
    }, { tokens: 0, peak: 0, days: 0 });
  }

  // SVG path through [x, y] points with monotone cubic interpolation
  // (Fritsch-Carlson, as d3.curveMonotoneX): smooth, and never overshoots,
  // so a curve over non-negative data never dips below zero.
  function monotonePath(pts) {
    var n = pts.length;
    if (!n) return "";
    var f = function (v) { return Math.round(v * 100) / 100; };
    var d = "M" + f(pts[0][0]) + "," + f(pts[0][1]);
    if (n === 1) return d;
    if (n === 2) return d + "L" + f(pts[1][0]) + "," + f(pts[1][1]);
    var dx = [], s = [], m = [];
    for (var i = 0; i < n - 1; i++) {
      dx[i] = pts[i + 1][0] - pts[i][0];
      s[i] = dx[i] ? (pts[i + 1][1] - pts[i][1]) / dx[i] : 0;
    }
    m[0] = s[0];
    m[n - 1] = s[n - 2];
    for (i = 1; i < n - 1; i++) {
      m[i] = s[i - 1] * s[i] <= 0 ? 0 :
        3 * (dx[i - 1] + dx[i]) / ((2 * dx[i] + dx[i - 1]) / s[i - 1] + (dx[i] + 2 * dx[i - 1]) / s[i]);
    }
    for (i = 0; i < n - 1; i++) {
      var h = dx[i] / 3;
      d += "C" + f(pts[i][0] + h) + "," + f(pts[i][1] + m[i] * h) + " " +
        f(pts[i + 1][0] - h) + "," + f(pts[i + 1][1] - m[i + 1] * h) + " " +
        f(pts[i + 1][0]) + "," + f(pts[i + 1][1]);
    }
    return d;
  }

  // A round axis maximum at or above `max` (1, 2, 2.5 or 5 times a power of
  // ten) so the top gridline carries a tidy label.
  function niceMax(max) {
    if (!(max > 0)) return 1;
    var p = Math.pow(10, Math.floor(Math.log10(max)));
    var steps = [1, 2, 2.5, 5, 10];
    for (var i = 0; i < steps.length; i++) if (steps[i] * p >= max) return steps[i] * p;
    return 10 * p;
  }

  return { fill: fill, totals: totals, monotonePath: monotonePath, niceMax: niceMax };
});
