/* Chooses the installer to download for a platform from the GitHub releases API JSON.
 * Works in the browser (window.TokenMonPickAsset) and in node (module.exports). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TokenMonPickAsset = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // macOS pkg names. Releases that ship the Rust beta (TokenMon-RustBeta-<ver>.pkg) name the Swift
  // app TokenMon-<ver>.pkg. From the release where the Rust app is the macOS app on, TokenMon-<ver>.pkg
  // is the Rust app and the Swift app, while it still ships, is TokenMon-Swift-<ver>.pkg.
  var SWIFT_PKG = /^TokenMon-Swift-\d[^/]*\.pkg$/i;
  var PLAIN_PKG = /^TokenMon-\d[^/]*\.pkg$/i;
  var RUST_BETA_PKG = /^TokenMon-RustBeta-\d[^/]*\.pkg$/i;
  var NOTHING = /$^/;

  function ships(names, pattern) {
    return names.some(function (n) { return pattern.test(n); });
  }

  // tag: release tag pattern; asset(names): the installer file name pattern for a release whose
  // asset names are `names`. Both case-insensitive. No pattern matches a .zip or -dSYM.zip.
  var PLATFORMS = {
    "mac-rust": {
      tag: /^v\d/i,
      asset: function (names) { return ships(names, RUST_BETA_PKG) ? RUST_BETA_PKG : PLAIN_PKG; },
    },
    "mac-swift": {
      tag: /^v\d/i,
      asset: function (names) {
        if (ships(names, SWIFT_PKG)) return SWIFT_PKG;
        return ships(names, RUST_BETA_PKG) ? PLAIN_PKG : NOTHING;
      },
    },
    windows: {
      tag: /^windows-v\d/i,
      asset: function () { return /^tokenmon-windows-\d[^/]*-x64\.msi$/i; },
    },
  };

  function versionFrom(tag) {
    return String(tag || "").replace(/^windows-/i, "").replace(/^v/i, "");
  }

  // Returns { name, url, version, tag } for the newest matching release, or null.
  // The API lists releases newest first; that order is kept.
  function pickAsset(platform, releases) {
    var spec = Object.prototype.hasOwnProperty.call(PLATFORMS, platform) ? PLATFORMS[platform] : null;
    if (!spec || !Array.isArray(releases)) return null;
    for (var i = 0; i < releases.length; i++) {
      var release = releases[i];
      if (!release || release.draft || release.prerelease) continue;
      if (!spec.tag.test(String(release.tag_name || ""))) continue;
      var assets = Array.isArray(release.assets) ? release.assets : [];
      var names = assets.map(function (a) { return String((a && a.name) || ""); });
      var pattern = spec.asset(names);
      for (var j = 0; j < assets.length; j++) {
        var asset = assets[j];
        if (asset && pattern.test(String(asset.name || "")) && asset.browser_download_url) {
          return {
            name: asset.name,
            url: asset.browser_download_url,
            version: versionFrom(release.tag_name),
            tag: release.tag_name,
          };
        }
      }
    }
    return null;
  }

  // Whether the download page should start the file now. A fresh visit (a link, the donation flow,
  // typing the URL) always starts it; a reload or back/forward to a page whose file already started
  // does not, so the file is not downloaded again.
  function shouldAutoStart(navType, startedUrl, url) {
    var revisit = navType === "reload" || navType === "back_forward";
    return !(revisit && startedUrl === url);
  }

  return { pickAsset: pickAsset, shouldAutoStart: shouldAutoStart, PLATFORMS: PLATFORMS };
});
