/* Chooses the installer to download for a platform from the GitHub releases API JSON.
 * Works in the browser (window.TokenMonPickAsset) and in node (module.exports). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TokenMonPickAsset = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // tag: release tag pattern; asset: installer file name pattern. Both case-insensitive.
  // mac-swift must not match TokenMon-RustBeta-<ver>.pkg, -dSYM.zip or plain .zip.
  var PLATFORMS = {
    "mac-swift": { tag: /^v\d/i, asset: /^TokenMon-\d[^/]*\.pkg$/i },
    "mac-rust": { tag: /^v\d/i, asset: /^TokenMon-RustBeta-\d[^/]*\.pkg$/i },
    windows: { tag: /^windows-v\d/i, asset: /^tokenmon-windows-\d[^/]*-x64\.msi$/i },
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
      for (var j = 0; j < assets.length; j++) {
        var asset = assets[j];
        if (asset && spec.asset.test(String(asset.name || "")) && asset.browser_download_url) {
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

  return { pickAsset: pickAsset, PLATFORMS: PLATFORMS };
});
