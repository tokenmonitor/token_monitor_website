/* Pure path for the character's jumps on the hourly chart: one diagonal arc
 * that follows the bars between two points and always passes over them.
 * Works in the browser (window.TokenMonJump) and in node (module.exports). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TokenMonJump = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var STEPS = 80;

  // from, to: { x: 0..1 across the chart, y: px above its floor }.
  // width: chart width in px. half: half the character's width plus half a bar's.
  // tops: bar heights in px, evenly spaced; bars of 4px or less are flat ground.
  function arc(from, to, width, half, tops) {
    var span = Math.abs(to.x - from.x) * width;
    // Room to spare: a little air beside each bar, and one step of the path.
    var reach = half + Math.min(6, width / 90) + span / STEPS;
    var xs = [], floor = [];
    for (var j = 0; j <= STEPS; j++) {
      xs[j] = from.x + (to.x - from.x) * j / STEPS;
      floor[j] = tops.reduce(function (most, height, i) {
        var near = Math.abs(xs[j] * width - (i + 0.5) * width / tops.length) < reach;
        return height > 4 && near ? Math.max(most, height) : most;
      }, 0);
    }
    floor[0] = from.y;
    floor[STEPS] = to.y;

    // Stretch a string over the bars...
    var pins = [];
    floor.forEach(function (y, k) {
      while (pins.length > 1) {
        var a = pins[pins.length - 2], b = pins[pins.length - 1];
        if ((b[1] - a[1]) * (k - a[0]) > (y - a[1]) * (b[0] - a[0])) break;
        pins.pop();
      }
      pins.push([k, y]);
    });
    var at = 0;
    var line = floor.map(function (_, k) {
      while (at < pins.length - 2 && pins[at + 1][0] < k) at++;
      var a = pins[at], b = pins[at + 1];
      return a[1] + (b[1] - a[1]) * (k - a[0]) / (b[0] - a[0]);
    });

    // ...round its corners off and add some bounce, but never sag into a bar.
    var wide = Math.max(2, Math.min(16, Math.round(STEPS * 40 / (span || 1))));
    return xs.map(function (x, k) {
      if (k === 0 || k === STEPS) return { x: x, y: floor[k] };
      var w = Math.min(k, STEPS - k, wide), sum = 0;
      for (var i = k - w; i <= k + w; i++) sum += line[i];
      return { x: x, y: Math.max(line[k] + 1, sum / (2 * w + 1) + 28 * Math.pow(Math.sin(Math.PI * k / STEPS), 0.8)) };
    });
  }

  return { arc: arc };
});
