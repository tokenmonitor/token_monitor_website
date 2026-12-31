/* Pure leaderboard time-frame logic: the UTC dates each period covers and the
 * query that asks the stats API for it. Mirrors period_range() in
 * stats/src/lib.rs. Works in the browser (window.TokenMonRange) and in node. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TokenMonRange = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // Display order. "week" is the default the API uses without ?period=.
  var PERIODS = [
    ["today", "Today"],
    ["yesterday", "Yesterday"],
    ["week", "Last 7 days"],
    ["30d", "Last 30 days"],
    ["month", "This month"],
    ["last_month", "Last month"],
    ["all", "All time"],
    ["custom", "Custom range"]
  ];
  var DEFAULT = "week";
  var EPOCH = "1970-01-01";
  // Custom ranges start no earlier than the leaderboard's launch month.
  var CUSTOM_START = "2026-10-01";
  var DAY_MS = 86400000;

  function known(period) {
    return PERIODS.some(function (p) { return p[0] === period; });
  }

  // "YYYY-MM-DD" for a Date, in UTC.
  function iso(date) {
    return date.toISOString().slice(0, 10);
  }

  // A canonical "YYYY-MM-DD" string, or null.
  function parse(text) {
    if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
    var date = new Date(text + "T00:00:00Z");
    return isNaN(date) || iso(date) !== text ? null : date;
  }

  // Inclusive UTC [from, to] as "YYYY-MM-DD" strings, or null for an unknown
  // period or a bad custom range. `today` is a Date; only its UTC date counts.
  // Reports are daily totals, so every period covers whole UTC dates.
  function range(period, from, to, today) {
    var t = new Date(iso(today) + "T00:00:00Z");
    var back = function (days) { return iso(new Date(t.getTime() - days * DAY_MS)); };
    var first = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 1));
    var r;
    switch (period) {
      case "today": r = [iso(t), iso(t)]; break;
      case "yesterday": r = [back(1), back(1)]; break;
      case "week": r = [back(6), iso(t)]; break;
      case "30d": r = [back(29), iso(t)]; break;
      case "month": r = [iso(first), iso(t)]; break;
      case "last_month":
        r = [iso(new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - 1, 1))), iso(new Date(first.getTime() - DAY_MS))];
        break;
      case "all": r = [EPOCH, iso(t)]; break;
      case "custom":
        if (!parse(from) || !parse(to) || from < CUSTOM_START) return null;
        r = [from, to];
        break;
      default: return null;
    }
    return r[0] <= r[1] && r[1] <= iso(t) && r[0] >= EPOCH ? r : null;
  }

  // The line beside the dates: they are UTC dates and, for a visitor whose
  // clock differs, when the current one started by it. `timeZone` and
  // `hourCycle` default to the visitor's own.
  function dayNote(now, timeZone, hourCycle) {
    var cycle = hourCycle || new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hourCycle;
    var clock = function (hours) {
      return new Intl.DateTimeFormat("en", { timeZone: timeZone, hour: "numeric", minute: "2-digit", hourCycle: hours })
        .format(new Date(iso(now) + "T00:00:00Z"));
    };
    var note = "Days are in UTC.";
    if (clock("h23") === "00:00") return note;
    return note + " Today started at " + clock(cycle === "h23" || cycle === "h24" ? "h23" : "h12") + " your time.";
  }

  // The selection in a page URL's search string, falling back to the default.
  function fromSearch(search) {
    var q = new URLSearchParams(search);
    var period = q.get("period") || DEFAULT;
    if (!known(period)) period = DEFAULT;
    var from = q.get("from") || "";
    var to = q.get("to") || "";
    return { period: period, from: period === "custom" ? from : "", to: period === "custom" ? to : "" };
  }

  // API and page query parameters for a selection (default period omitted).
  function params(selection) {
    var q = new URLSearchParams();
    if (selection.period !== DEFAULT) q.set("period", selection.period);
    if (selection.period === "custom") {
      q.set("from", selection.from);
      q.set("to", selection.to);
    }
    return q;
  }

  return { PERIODS: PERIODS, DEFAULT: DEFAULT, CUSTOM_START: CUSTOM_START, known: known, iso: iso, parse: parse, range: range, dayNote: dayNote, fromSearch: fromSearch, params: params };
});
