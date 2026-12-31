const test = require("node:test");
const assert = require("node:assert/strict");
const r = require("../leaderboard-range.js");

const day = text => new Date(text + "T15:30:00Z");

test("each period covers whole UTC dates ending today", () => {
  const today = day("2026-03-31");
  assert.deepEqual(r.range("today", "", "", today), ["2026-03-31", "2026-03-31"]);
  assert.deepEqual(r.range("yesterday", "", "", today), ["2026-03-30", "2026-03-30"]);
  assert.equal(r.range("day", "", "", today), null);
  assert.deepEqual(r.range("week", "", "", today), ["2026-03-25", "2026-03-31"]);
  assert.deepEqual(r.range("30d", "", "", today), ["2026-03-02", "2026-03-31"]);
  assert.deepEqual(r.range("month", "", "", today), ["2026-03-01", "2026-03-31"]);
  assert.deepEqual(r.range("last_month", "", "", today), ["2026-02-01", "2026-02-28"]);
  assert.deepEqual(r.range("all", "", "", today), ["1970-01-01", "2026-03-31"]);
  assert.equal(r.range("year", "", "", today), null);
});

test("calendar months cross year boundaries", () => {
  assert.deepEqual(r.range("last_month", "", "", day("2026-01-05")), ["2025-12-01", "2025-12-31"]);
  assert.deepEqual(r.range("month", "", "", day("2026-01-01")), ["2026-01-01", "2026-01-01"]);
  assert.deepEqual(r.range("last_month", "", "", day("2028-03-10")), ["2028-02-01", "2028-02-29"]);
});

test("the UTC date decides today, not the local one", () => {
  assert.deepEqual(r.range("today", "", "", new Date("2026-04-01T00:30:00Z")), ["2026-04-01", "2026-04-01"]);
  assert.deepEqual(r.range("yesterday", "", "", new Date("2026-04-01T00:30:00Z")), ["2026-03-31", "2026-03-31"]);
  assert.deepEqual(r.range("today", "", "", new Date("2026-03-31T23:59:59Z")), ["2026-03-31", "2026-03-31"]);
});

test("custom ranges must be canonical, ordered, from Oct 1 2026 and not in the future", () => {
  const today = day("2027-03-31");
  assert.equal(r.CUSTOM_START, "2026-10-01");
  assert.deepEqual(r.range("custom", "2026-10-01", "2026-10-01", today), ["2026-10-01", "2026-10-01"]);
  assert.deepEqual(r.range("custom", "2027-01-10", "2027-02-03", today), ["2027-01-10", "2027-02-03"]);
  assert.deepEqual(r.range("custom", "2027-03-31", "2027-03-31", today), ["2027-03-31", "2027-03-31"]);
  for (const [from, to] of [["2026-09-30", "2026-10-05"], ["2027-02-03", "2027-01-10"], ["2027-03-01", "2027-04-01"], ["1969-12-31", "2027-01-01"], ["2027-1-10", "2027-02-03"], ["2027-01-10", ""], ["2027-02-30", "2027-03-01"]]) {
    assert.equal(r.range("custom", from, to, today), null, from + ".." + to);
  }
});

test("URL selection falls back to the default and keeps dates only for custom", () => {
  assert.deepEqual(r.fromSearch(""), { period: "week", from: "", to: "" });
  assert.deepEqual(r.fromSearch("?period=bogus"), { period: "week", from: "", to: "" });
  assert.deepEqual(r.fromSearch("?period=all&from=2026-01-01"), { period: "all", from: "", to: "" });
  assert.deepEqual(r.fromSearch("?period=custom&from=2026-01-01&to=2026-01-31"), { period: "custom", from: "2026-01-01", to: "2026-01-31" });
});

test("query parameters omit the default period", () => {
  assert.equal(r.params({ period: "week" }).toString(), "");
  assert.equal(r.params({ period: "30d" }).toString(), "period=30d");
  assert.equal(r.params({ period: "custom", from: "2026-01-01", to: "2026-01-31" }).toString(), "period=custom&from=2026-01-01&to=2026-01-31");
});

// Narrow no-break spaces come and go with the ICU version.
const note = (at, zone, cycle) => r.dayNote(new Date(at), zone, cycle).replace(/\s/g, " ");

test("the day note says when the current UTC day started by the visitor's clock", () => {
  assert.equal(note("2026-07-15T12:00:00Z", "America/Los_Angeles", "h12"), "Days are in UTC. Today started at 5:00 PM your time.");
  assert.equal(note("2026-07-15T12:00:00Z", "Asia/Tokyo", "h23"), "Days are in UTC. Today started at 09:00 your time.");
  assert.equal(note("2026-07-15T12:00:00Z", "Asia/Kolkata", "h12"), "Days are in UTC. Today started at 5:30 AM your time.");
  assert.equal(note("2026-07-15T12:00:00Z", "America/St_Johns", "h23"), "Days are in UTC. Today started at 21:30 your time.");
});

test("the day note follows a DST change", () => {
  assert.equal(note("2026-03-07T12:00:00Z", "America/New_York", "h12"), "Days are in UTC. Today started at 7:00 PM your time.");
  assert.equal(note("2026-03-09T12:00:00Z", "America/New_York", "h12"), "Days are in UTC. Today started at 8:00 PM your time.");
  // The clocks go forward at 07:00 UTC, after the day has started.
  assert.equal(note("2026-03-08T12:00:00Z", "America/New_York", "h12"), "Days are in UTC. Today started at 7:00 PM your time.");
});

test("a visitor on UTC gets no time", () => {
  assert.equal(note("2026-07-15T12:00:00Z", "UTC", "h12"), "Days are in UTC.");
  assert.equal(note("2026-01-15T12:00:00Z", "Europe/London", "h23"), "Days are in UTC.");
  assert.equal(note("2026-07-15T12:00:00Z", "Europe/London", "h23"), "Days are in UTC. Today started at 01:00 your time.");
});

test("every listed period except custom resolves", () => {
  for (const [period] of r.PERIODS) {
    if (period !== "custom") assert.ok(r.range(period, "", "", day("2026-03-31")), period);
    assert.ok(r.known(period));
  }
  assert.equal(r.PERIODS.length, 8);
});
