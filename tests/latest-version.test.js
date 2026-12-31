const test = require("node:test");
const assert = require("node:assert/strict");
const latest = require("../latest-version.js");

/// Only the main release tag gives a version; platform tags and junk do not.
test("versionFromTag reads v-tags only", () => {
  assert.equal(latest.versionFromTag("v1.17.3"), "1.17.3");
  assert.equal(latest.versionFromTag("windows-v1.17.3"), null);
  assert.equal(latest.versionFromTag("linux-v1.17.3"), null);
  assert.equal(latest.versionFromTag("v1.17"), null);
  assert.equal(latest.versionFromTag(""), null);
  assert.equal(latest.versionFromTag(undefined), null);
  assert.equal(latest.versionFromTag("v1.17.3<script>"), null);
});

/// The cache holds for an hour and rejects malformed, future or tampered entries.
test("fromCache honours the hour and rejects bad entries", () => {
  const at = 1_800_000_000_000;
  const raw = JSON.stringify({ version: "1.17.3", at });
  assert.equal(latest.fromCache(raw, at + 1000), "1.17.3");
  assert.equal(latest.fromCache(raw, at + latest.TTL_MS + 1), null);
  assert.equal(latest.fromCache(raw, at - 1), null);
  assert.equal(latest.fromCache("{", at), null);
  assert.equal(latest.fromCache(null, at), null);
  assert.equal(latest.fromCache(JSON.stringify({ version: "<b>x</b>", at }), at), null);
});

/// show() fills and reveals every marked element, as text (never HTML).
test("show fills every marked element as text", () => {
  const els = [0, 1].map(() => ({ hidden: true, textContent: "", attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } }));
  latest.show({ querySelectorAll: () => els }, "1.17.3");
  for (const el of els) {
    assert.equal(el.textContent, "v1.17.3");
    assert.equal(el.hidden, false);
    assert.equal(el.attrs["aria-label"], "Latest version 1.17.3: release notes");
  }
});
