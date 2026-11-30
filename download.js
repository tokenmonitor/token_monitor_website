(() => {
  "use strict";

  const API = "https://api.github.com/repos/tokenmonitor/token_monitor/releases?per_page=30";
  const STARTED_KEY = "tokenmon.dlStarted";

  const PLATFORMS = {
    "mac-rust": {
      label: "TokenMon for macOS",
      hint: "This build is unsigned, so macOS Gatekeeper may warn when you open the installer. Right-click the .pkg and choose Open, then confirm. It replaces the Swift app and keeps your sign-ins. macOS asks once to let TokenMon read its Keychain item. Choose Always Allow.",
    },
    "mac-swift": {
      label: "TokenMon for macOS (Swift client)",
      hint: "This build is unsigned, so macOS Gatekeeper may warn when you open the installer. Right-click the .pkg and choose Open, then confirm. After each update macOS asks once to let TokenMon read its Keychain item. Choose Always Allow.",
    },
    windows: {
      label: "TokenMon for Windows",
      hint: "This installer isn't code signed yet, so Windows SmartScreen may show a warning. Click More info, then Run anyway.",
    },
  };

  const $ = (sel) => document.querySelector(sel);
  const picker = window.TokenMonPickAsset;

  const platform = new URLSearchParams(window.location.search).get("platform");
  const info = Object.prototype.hasOwnProperty.call(PLATFORMS, platform) ? PLATFORMS[platform] : null;

  // Arriving from a donation: greet the donor, not just the downloader.
  const donated = new URLSearchParams(window.location.search).get("donated");
  if (donated === "monthly" || donated === "once") {
    $("#dlTitle").innerHTML = "Thank you for<br><em>supporting TokenMon.</em>";
  }

  const status = $("#dlStatus");
  const fallback = $("#dlFallback");

  const fail = (text) => {
    status.textContent = text;
    fallback.hidden = false;
  };

  const store = {
    get: (k) => { try { return window.sessionStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { window.sessionStorage.setItem(k, v); } catch (e) { /* storage may be blocked */ } },
  };

  const show = (asset) => {
    $("#dlFile").textContent = asset.name;
    $("#dlVersion").textContent = `${info.label}, version ${asset.version}`;
    $("#dlLink").href = asset.url;
    $("#dlHint").textContent = info.hint;
    $("#dlCard").hidden = false;
    status.textContent = "Your download is on its way.";
    // Start on every fresh visit; skip only a reload or back/forward of a file that already started.
    const nav = (window.performance && performance.getEntriesByType("navigation")[0]) || {};
    const startedBefore = store.get(STARTED_KEY);
    store.set(STARTED_KEY, asset.url);
    if (!picker.shouldAutoStart(nav.type, startedBefore, asset.url)) return;
    window.setTimeout(() => window.location.assign(asset.url), 600);
  };

  if (!info) {
    fail("Pick a download from the home page and it will start here.");
    return;
  }
  if (!picker) {
    fail("Couldn't work out which file to download. You can get it from GitHub Releases.");
    return;
  }

  fetch(API, { headers: { Accept: "application/vnd.github+json" } })
    .then((res) => {
      if (!res.ok) throw new Error(`GitHub API ${res.status}`);
      return res.json();
    })
    .then((releases) => {
      const asset = picker.pickAsset(platform, releases);
      if (asset) show(asset);
      else fail("There isn't a published release for this platform yet. You can check GitHub Releases for the latest builds.");
    })
    .catch(() => fail("Couldn't reach GitHub to find the latest release. It may be rate limiting requests, so try again in a minute, or get the installer from GitHub Releases."));

})();
