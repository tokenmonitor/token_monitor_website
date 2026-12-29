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

  // Rise per step at each evenly spaced value: the slopes monotonePath draws with.
  function slopes(ys) {
    var n = ys.length;
    return ys.map(function (y, i) {
      if (n < 2) return 0;
      var before = i > 0 ? y - ys[i - 1] : ys[1] - y;
      var after = i < n - 1 ? ys[i + 1] - y : before;
      if (i === 0) return after;
      return before * after <= 0 ? 0 : 2 / (1 / before + 1 / after);
    });
  }

  // The curve's height and rise per step at x, from 0 (first value) to 1 (last).
  function heightAt(ys, x) {
    var m = slopes(ys), last = ys.length - 1;
    if (last < 1) return [ys[0] || 0, 0];
    var i = Math.max(0, Math.min(last - 1, Math.floor(x * last))), t = x * last - i, q = t * t, c = q * t;
    return [
      (2 * c - 3 * q + 1) * ys[i] + (c - 2 * q + t) * m[i] + (3 * q - 2 * c) * ys[i + 1] + (c - q) * m[i + 1],
      (6 * q - 6 * t) * ys[i] + (3 * q - 4 * t + 1) * m[i] + (6 * t - 6 * q) * ys[i + 1] + (3 * q - 2 * t) * m[i + 1]
    ];
  }

  return { slopes: slopes, heightAt: heightAt, fill: fill, totals: totals, monotonePath: monotonePath, niceMax: niceMax };
});
