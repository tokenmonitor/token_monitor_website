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

const mac = (v) => rel(`v${v}`, [`TokenMon-${v}.zip`, `TokenMon-${v}-dSYM.zip`, `TokenMon-${v}.pkg`]);
const win = (v) => rel(`windows-v${v}`, [`tokenmon-windows-${v}-x64.msi`, `tokenmon-windows-${v}-x64.zip`]);

test("mac picks the pkg, not the zip or dSYM", () => {
  const got = pickAsset("mac", [win("1.15.0"), mac("1.15.0")]);
  assert.equal(got.name, "TokenMon-1.15.0.pkg");
  assert.equal(got.version, "1.15.0");
  assert.equal(got.url, dl("TokenMon-1.15.0.pkg"));
});

test("mac never offers a release before 1.15.0, whose pkg is the retired Swift app", () => {
  assert.equal(pickAsset("mac", [mac("1.14.0")]), null);
  assert.equal(pickAsset("mac", [mac("1.9.9")]), null);
  assert.equal(pickAsset("mac", [mac("1.15.1"), mac("1.14.0")]).version, "1.15.1");
  assert.equal(pickAsset("mac", [mac("2.0.0")]).version, "2.0.0");
  assert.equal(pickAsset("mac", [mac("1.100.0")]).version, "1.100.0");
});

test("the retired mac-swift and mac-rust names resolve to nothing in the picker", () => {
  assert.equal(pickAsset("mac-swift", [mac("1.15.0")]), null);
  assert.equal(pickAsset("mac-rust", [mac("1.15.0")]), null);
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
  const got = pickAsset("mac", [
    { ...mac("1.16.0"), draft: true },
    { ...mac("1.15.5"), prerelease: true },
    mac("1.15.0"),
  ]);
  assert.equal(got.version, "1.15.0");
});

test("returns null when nothing matches or input is bad", () => {
  assert.equal(pickAsset("windows", [mac("1.15.0")]), null);
  assert.equal(pickAsset("mac", [win("0.3.0")]), null);
  assert.equal(pickAsset("mac", []), null);
  assert.equal(pickAsset("mac", null), null);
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
