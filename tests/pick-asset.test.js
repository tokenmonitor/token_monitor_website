const test = require("node:test");
const assert = require("node:assert/strict");
const { pickAsset } = require("../pick-asset.js");

const dl = (n) => `https://github.com/tokenmonitor/token_monitor/releases/download/x/${n}`;
const rel = (tag, names, extra = {}) => ({
  tag_name: tag,
  draft: false,
  prerelease: false,
  assets: names.map((name) => ({ name, browser_download_url: dl(name) })),
  ...extra,
});

const mac = (v) => rel(`v${v}`, [`TokenMon-${v}.zip`, `TokenMon-${v}-dSYM.zip`, `TokenMon-RustBeta-${v}.pkg`, `TokenMon-${v}.pkg`]);
const win = (v) => rel(`windows-v${v}`, [`tokenmon-windows-${v}-x64.msi`, `tokenmon-windows-${v}-x64.zip`]);

test("mac-swift picks the Swift pkg, not the RustBeta pkg, zip or dSYM", () => {
  const got = pickAsset("mac-swift", [win("0.3.0"), mac("1.14.0")]);
  assert.equal(got.name, "TokenMon-1.14.0.pkg");
  assert.equal(got.version, "1.14.0");
  assert.equal(got.url, dl("TokenMon-1.14.0.pkg"));
});

test("mac-rust picks the RustBeta pkg", () => {
  assert.equal(pickAsset("mac-rust", [mac("1.14.0")]).name, "TokenMon-RustBeta-1.14.0.pkg");
});

test("windows picks the x64 msi from a windows-v tag", () => {
  const got = pickAsset("windows", [mac("1.14.0"), win("0.3.0")]);
  assert.equal(got.name, "tokenmon-windows-0.3.0-x64.msi");
  assert.equal(got.version, "0.3.0");
  assert.equal(got.tag, "windows-v0.3.0");
});

test("matching is case-insensitive", () => {
  const got = pickAsset("windows", [rel("Windows-V1.0.0", ["TokenMon-Windows-1.0.0-X64.MSI"])]);
  assert.equal(got.version, "1.0.0");
});

test("drafts and prereleases are skipped, falling back to an older release", () => {
  const got = pickAsset("mac-swift", [
    { ...mac("1.15.0"), draft: true },
    { ...mac("1.14.5"), prerelease: true },
    mac("1.14.0"),
  ]);
  assert.equal(got.version, "1.14.0");
});

test("the Swift release without a Swift pkg is skipped", () => {
  const onlyRust = rel("v1.15.0", ["TokenMon-RustBeta-1.15.0.pkg"]);
  assert.equal(pickAsset("mac-swift", [onlyRust, mac("1.14.0")]).version, "1.14.0");
});

test("returns null when nothing matches or input is bad", () => {
  assert.equal(pickAsset("windows", [mac("1.14.0")]), null);
  assert.equal(pickAsset("mac-swift", [win("0.3.0")]), null);
  assert.equal(pickAsset("mac-swift", []), null);
  assert.equal(pickAsset("mac-swift", null), null);
  assert.equal(pickAsset("linux", [mac("1.14.0")]), null);
  assert.equal(pickAsset("__proto__", [mac("1.14.0")]), null);
});

const { shouldAutoStart } = require("../pick-asset.js");

test("a fresh visit always starts the download, even if the same file started earlier in this tab", () => {
  assert.equal(shouldAutoStart("navigate", "https://x/a.msi", "https://x/a.msi"), true);
  assert.equal(shouldAutoStart(undefined, "https://x/a.msi", "https://x/a.msi"), true);
});

test("a reload or back/forward does not start a file that already started", () => {
  assert.equal(shouldAutoStart("reload", "https://x/a.msi", "https://x/a.msi"), false);
  assert.equal(shouldAutoStart("back_forward", "https://x/a.msi", "https://x/a.msi"), false);
});

test("a reload still starts when nothing, or a different file, started before", () => {
  assert.equal(shouldAutoStart("reload", null, "https://x/a.msi"), true);
  assert.equal(shouldAutoStart("reload", "https://x/b.pkg", "https://x/a.msi"), true);
});
