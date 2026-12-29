const test = require("node:test");
const assert = require("node:assert/strict");
const { arc } = require("../jump.js");

// The home page's sample day, and the chart at desktop, tablet and phone width.
const tops = [0, 0, 1, 7, 12, 8, 8, 12, 12, 13, 7, 3, 0, 0, 0, 0, 0].map((n) => Math.max(3, n / 13 * 250));
const sizes = [{ width: 950, bot: 50, bar: 24 }, { width: 650, bot: 36, bar: 14.7 }, { width: 270, bot: 20, bar: 10 }];
const spot = (i) => (i < 0 ? { x: 13.6 / 17, y: 0 } : { x: (i + 0.5) / 17, y: tops[i] - 1 });

test("no jump passes through a bar", () => {
  for (const { width, bot, bar } of sizes) {
    for (let a = -1; a < 17; a++) for (let b = -1; b < 17; b++) {
      if (a === b) continue;
      for (const { x, y } of arc(spot(a), spot(b), width, bot / 2 + bar / 2, tops)) {
        tops.forEach((top, i) => {
          const beside = Math.abs(x * width - (i + 0.5) * width / 17) >= bot / 2 + bar / 2;
          assert.ok(top <= 4 || beside || y >= top - 1, `${a} to ${b} at ${width}px meets bar ${i}`);
        });
      }
    }
  }
});

test("a jump starts and lands where it should, and stays near the bars", () => {
  const path = arc(spot(5), spot(9), 950, 37, tops);
  assert.deepEqual(path[0], spot(5));
  assert.equal(path.at(-1).y, spot(9).y);
  assert.ok(Math.abs(path.at(-1).x - spot(9).x) < 1e-9);
  assert.ok(Math.max(...path.map((p) => p.y)) <= 250 + 30);
});
