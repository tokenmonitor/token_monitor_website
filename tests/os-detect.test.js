const test = require("node:test");
const assert = require("node:assert/strict");
const os = require("../os-detect.js");

const UA = {
  mac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  windows: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  linux: "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0",
  ubuntu: "Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0",
  android: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36",
  chromeos: "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
};

/// Desktop user agents map to the matching download.
test("detectPlatform reads desktop user agents", () => {
  assert.equal(os.detectPlatform("", UA.mac), "mac");
  assert.equal(os.detectPlatform("", UA.windows), "windows");
  assert.equal(os.detectPlatform("", UA.linux), "linux");
  assert.equal(os.detectPlatform(undefined, UA.ubuntu), "linux");
});

/// The client-hint platform wins over the user agent string when present.
test("detectPlatform prefers the userAgentData platform hint", () => {
  assert.equal(os.detectPlatform("Windows", UA.mac), "windows");
  assert.equal(os.detectPlatform("macOS", UA.windows), "mac");
  assert.equal(os.detectPlatform("Linux", UA.windows), "linux");
});

/// Phones, tablets and ChromeOS report Linux or Mac OS X but get no desktop pick.
test("detectPlatform returns null for mobile, ChromeOS and unknown", () => {
  assert.equal(os.detectPlatform("", UA.android), null);
  assert.equal(os.detectPlatform("Android", UA.android), null);
  assert.equal(os.detectPlatform("", UA.chromeos), null);
  assert.equal(os.detectPlatform("Chrome OS", UA.chromeos), null);
  assert.equal(os.detectPlatform("", UA.iphone), null);
  assert.equal(os.detectPlatform("", ""), null);
  assert.equal(os.detectPlatform(null, null), null);
});

/// The detected platform moves first and the others keep their order; no platform keeps the order.
test("orderForPlatform puts the detected platform first", () => {
  const items = [{ platform: "mac" }, { platform: "windows" }, { platform: "linux" }];
  assert.deepEqual(os.orderForPlatform(items, "linux").map((i) => i.platform), ["linux", "mac", "windows"]);
  assert.deepEqual(os.orderForPlatform(items, "windows").map((i) => i.platform), ["windows", "mac", "linux"]);
  assert.deepEqual(os.orderForPlatform(items, "mac").map((i) => i.platform), ["mac", "windows", "linux"]);
  assert.deepEqual(os.orderForPlatform(items, null).map((i) => i.platform), ["mac", "windows", "linux"]);
  assert.notEqual(os.orderForPlatform(items, null), items);
});
