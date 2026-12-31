/* The newest TokenMon version, shown beside the brand in every page header. It is the release
 * GitHub marks "latest" (the Mac release; Windows and Linux ship the same version), cached for an
 * hour so pages do not spend GitHub's rate limit. Works in the browser (window.TokenMonLatest) and
 * in node (module.exports). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TokenMonLatest = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var API = "https://api.github.com/repos/tokenmonitor/token_monitor/releases/latest";
  var KEY = "tokenmon.latestVersion";
  var TTL_MS = 60 * 60 * 1000;

  // "1.17.3" from a release tag ("v1.17.3"), or null for any other tag (windows-v1.17.3, drafts).
  function versionFromTag(tag) {
    var m = /^v(\d+\.\d+\.\d+)$/.exec(String(tag || ""));
    return m ? m[1] : null;
  }

  // The cached version from its stored JSON, or null when absent, malformed or older than an hour.
  function fromCache(raw, now) {
    if (!raw) return null;
    var data;
    try { data = JSON.parse(raw); } catch (e) { return null; }
    if (!data || typeof data.at !== "number" || now < data.at || now - data.at > TTL_MS) return null;
    return versionFromTag("v" + data.version);
  }

  // Fills every [data-latest-version] element and shows it.
  function show(doc, version) {
    var els = doc.querySelectorAll("[data-latest-version]");
    for (var i = 0; i < els.length; i++) {
      els[i].textContent = "v" + version;
      els[i].setAttribute("aria-label", "Latest version " + version + ": release notes");
      els[i].hidden = false;
    }
  }

  function load(win) {
    var store = null;
    try { store = win.localStorage; } catch (e) { store = null; }
    var cached = store ? fromCache(store.getItem(KEY), Date.now()) : null;
    if (cached) { show(win.document, cached); return; }
    win.fetch(API, { headers: { Accept: "application/vnd.github+json" } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (release) {
        var version = release && versionFromTag(release.tag_name);
        if (!version) return;
        show(win.document, version);
        try { if (store) store.setItem(KEY, JSON.stringify({ version: version, at: Date.now() })); } catch (e) { /* full or blocked */ }
      })
      .catch(function () { /* stays hidden */ });
  }

  if (typeof window !== "undefined" && typeof document !== "undefined" && window.fetch) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { load(window); });
    else load(window);
  }

  return { API: API, TTL_MS: TTL_MS, versionFromTag: versionFromTag, fromCache: fromCache, show: show };
});
