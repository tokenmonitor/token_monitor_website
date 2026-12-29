const test = require("node:test");
const assert = require("node:assert/strict");
const c = require("../leaderboard-chart.js");

test("fill gives one entry per date with zeros for gaps", () => {
  const rows = [{ day: "2026-10-03", tokens: "7", ids: 1 }, { day: "2026-10-01", tokens: "1000000000000", ids: 2 }, { day: "2026-09-30", tokens: "9", ids: 1 }];
  assert.deepEqual(c.fill(rows, "2026-10-01", "2026-10-04"), [
    { day: "2026-10-01", tokens: 1e12, ids: 2 },
    { day: "2026-10-02", tokens: 0, ids: 0 },
    { day: "2026-10-03", tokens: 7, ids: 1 },
    { day: "2026-10-04", tokens: 0, ids: 0 }
  ]);
});

test("fill trims leading empty dates only when asked", () => {
  const rows = [{ day: "2026-10-03", tokens: "7", ids: 1 }];
  assert.equal(c.fill(rows, "1970-01-01", "2026-10-04", true).length, 2);
  assert.equal(c.fill([], "1970-01-01", "1970-01-03", true).length, 3);
  assert.equal(c.fill(rows, "2026-10-01", "2026-10-04", false).length, 4);
});

test("fill crosses month and leap-day boundaries", () => {
  const days = c.fill([], "2028-02-27", "2028-03-01").map(r => r.day);
  assert.deepEqual(days, ["2028-02-27", "2028-02-28", "2028-02-29", "2028-03-01"]);
});

test("totals cover every reporter, not one ID", () => {
  const days = c.fill([{ day: "2026-10-01", tokens: "30", ids: 3 }, { day: "2026-10-03", tokens: "12", ids: 2 }], "2026-10-01", "2026-10-04");
  assert.deepEqual(c.totals(days), { tokens: 42, peak: 30, days: 2 });
  assert.deepEqual(c.totals([]), { tokens: 0, peak: 0, days: 0 });
});

test("monotone path is smooth and never overshoots the data", () => {
  assert.equal(c.monotonePath([]), "");
  assert.equal(c.monotonePath([[0, 5]]), "M0,5");
  assert.equal(c.monotonePath([[0, 5], [10, 0]]), "M0,5L10,0");
  const pts = [[0, 100], [10, 0], [20, 0], [30, 100], [40, 50]];
  const d = c.monotonePath(pts);
  assert.match(d, /^M0,100C/);
  assert.equal((d.match(/C/g) || []).length, 4);
  const ys = d.replace(/^M[^C]*/, "").split(/[C ]/).filter(Boolean).map(p => Number(p.split(",")[1]));
  for (const y of ys) assert.ok(y >= 0 && y <= 100, "control point " + y + " outside the data");
  // A flat run stays flat: both control points of the 10..20 segment sit at 0.
  assert.match(d, /C13\.33,0 16\.67,0 20,0/);
});

test("niceMax rounds up to a tidy axis maximum", () => {
  assert.equal(c.niceMax(0), 1);
  assert.equal(c.niceMax(7), 10);
  assert.equal(c.niceMax(1.8e9), 2e9);
  assert.equal(c.niceMax(2.2e9), 2.5e9);
  assert.equal(c.niceMax(3e9), 5e9);
  assert.equal(c.niceMax(5e9), 5e9);
});

test("heightAt meets every value and never overshoots between them", () => {
  const ys = [40, 90, 90, 10, 0, 120];
  ys.forEach((y, i) => assert.ok(Math.abs(c.heightAt(ys, i / 5)[0] - y) < 1e-9));
  for (let k = 0; k < 500; k++) {
    const x = k / 500, i = Math.floor(x * 5), y = c.heightAt(ys, x)[0];
    assert.ok(y >= Math.min(ys[i], ys[i + 1]) - 1e-9 && y <= Math.max(ys[i], ys[i + 1]) + 1e-9);
  }
  assert.deepEqual(c.heightAt([7], 1), [7, 0]);
});
