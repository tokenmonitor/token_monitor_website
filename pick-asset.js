/* Chooses the installer to download for a platform from the GitHub releases API JSON.
 * Works in the browser (window.TokenMonPickAsset) and in node (module.exports). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TokenMonPickAsset = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // tag: release tag pattern; asset: installer file name pattern. Both case-insensitive.
  // min: the oldest release that may be offered. mac must not match -dSYM.zip or plain .zip, and
  // the macOS pkg of releases before 1.15.0 is the retired Swift app, which is never offered.
  var PLATFORMS = {
    mac: { tag: /^v\d/i, asset: /^TokenMon-\d[^/]*\.pkg$/i, min: [1, 15, 0] },
    windows: { tag: /^windows-v\d/i, asset: /^tokenmon-windows-\d[^/]*-x64\.msi$/i },
  };

  function versionFrom(tag) {
    return String(tag || "").replace(/^windows-/i, "").replace(/^v/i, "");
  }

  function atLeast(version, min) {
    var parts = String(version).split(".");
    for (var i = 0; i < 3; i++) {
      var a = parseInt(parts[i], 10) || 0;
      if (a !== min[i]) return a > min[i];
    }
    return true;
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
      if (spec.min && !atLeast(versionFrom(release.tag_name), spec.min)) continue;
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

  // Whether the download page should start the file now. A fresh visit (a link, the donation flow,
  // typing the URL) always starts it; a reload or back/forward to a page whose file already started
  // does not, so the file is not downloaded again.
  function shouldAutoStart(navType, startedUrl, url) {
    var revisit = navType === "reload" || navType === "back_forward";
    return !(revisit && startedUrl === url);
  }

  return { pickAsset: pickAsset, shouldAutoStart: shouldAutoStart, PLATFORMS: PLATFORMS };
});
