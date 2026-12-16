const test = require("node:test");
const assert = require("node:assert/strict");
const { pickAssets } = require("../pick-asset.js");
const pickAsset = (platform, releases) => pickAssets(platform, releases)[0] || null;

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

test("mac lists the pkg first", () => {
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

test("both desktop formats are offered without debug or checksum files", () => {
  assert.deepEqual(pickAssets("mac", [mac("1.16.1")]).map(f => f.name), ["TokenMon-1.16.1.pkg", "TokenMon-1.16.1.zip"]);
  assert.deepEqual(pickAssets("windows", [win("1.16.1")]).map(f => f.name),
    ["tokenmon-windows-1.16.1-x64.msi", "tokenmon-windows-1.16.1-x64.zip"]);
});

test("Linux release lists three packages for each CPU in a stable order", () => {
  const names = ["tokenmon_1.16.1_amd64.deb", "tokenmon-1.16.1-1.x86_64.rpm", "tokenmon-linux-1.16.1-x86_64.tar.gz",
    "tokenmon_1.16.1_arm64.deb", "tokenmon-1.16.1-1.aarch64.rpm", "tokenmon-linux-1.16.1-aarch64.tar.gz"];
  const files = pickAssets("linux", [mac("1.16.1"), rel("linux-v1.16.1", ["SHA256SUMS", ...names].reverse())]);
  assert.deepEqual(files.map(f => f.name), names);
  assert.deepEqual(files.map(f => f.arch), ["x86_64", "x86_64", "x86_64", "aarch64", "aarch64", "aarch64"]);
  assert.ok(files.every(f => f.version === "1.16.1"));
});

test("partial releases never mix versions or include untrusted URLs", () => {
  const latest = mac("1.17.0");
  latest.assets[0].browser_download_url = "javascript:alert(1)";
  latest.assets.push(...mac("1.16.0").assets);
  assert.deepEqual(pickAssets("mac", [latest, mac("1.16.0")]).map(f => f.name), ["TokenMon-1.17.0.pkg"]);
});
