/* Pure donation-form logic: amount validation, Stripe link choice and button label.
 * Works in the browser (window.TokenMonDonate) and in node (module.exports). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TokenMonDonate = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var MIN_AMOUNT = 1;
  var MAX_AMOUNT = 10000;

  // Dollars rounded to cents, or null when raw is not a valid amount.
  function parseAmount(raw) {
    var text = String(raw === undefined || raw === null ? "" : raw).trim();
    var value = Number(text);
    if (text === "" || !isFinite(value) || value < MIN_AMOUNT || value > MAX_AMOUNT) return null;
    return Math.round(value * 100) / 100;
  }

  function formatAmount(value) {
    var whole = Math.round(value * 100) % 100 === 0;
    return "$" + value.toLocaleString("en-US", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 });
  }

  // choice: preset number or "custom". Returns one of
  //   { ok: false, reason: "invalid" }
  //   { ok: false, reason: "unavailable", mode }   no link configured for that mode
  //   { ok: true, mode, url, amount }               mode may differ from the request:
  //   custom monthly with no MONTHLY_CUSTOM_LINK falls back to "once", flagged `fellBack`.
  function resolveLink(cfg, mode, choice, rawCustom) {
    var isCustom = choice === "custom";
    var amount = parseAmount(isCustom ? rawCustom : choice);
    if (amount === null) return { ok: false, reason: "invalid" };
    var link = "";
    var fellBack = false;
    var prefill = false;
    if (mode === "monthly") {
      if (isCustom) {
        if (cfg.MONTHLY_CUSTOM_LINK) { link = cfg.MONTHLY_CUSTOM_LINK; prefill = true; }
        else { mode = "once"; fellBack = true; link = cfg.TIP_LINK; prefill = true; }
      } else {
        link = (cfg.MONTHLY_LINKS || {})[choice] || "";
      }
    } else {
      link = cfg.TIP_LINK;
      prefill = true;
    }
    if (!link) return { ok: false, reason: "unavailable", mode: mode };
    var url = link;
    if (prefill) {
      var u = new URL(link);
      u.searchParams.set("prefilled_amount", String(Math.round(amount * 100)));
      url = u.toString();
    }
    return { ok: true, mode: mode, url: url, amount: amount, fellBack: fellBack };
  }

  function buttonLabel(mode, amount) {
    if (mode === "monthly") return amount === null ? "Support monthly" : "Support monthly (" + formatAmount(amount) + "/mo)";
    return amount === null ? "Give once" : "Give once (" + formatAmount(amount) + ")";
  }

  // Download flow: Download button -> support.html?download=<platform> (ask) -> Stripe -> thanks -> download.html.
  var PLATFORMS = ["mac", "windows", "linux"];
  // Links and saved choices from when macOS had two clients: both are the one macOS client now.
  var LEGACY = { "mac-swift": "mac", "mac-rust": "mac" };
  var PENDING_TTL_MS = 24 * 60 * 60 * 1000;

  function parsePlatform(value) {
    if (Object.prototype.hasOwnProperty.call(LEGACY, value)) return LEGACY[value];
    return PLATFORMS.indexOf(value) >= 0 ? value : null;
  }

  // download.html URL for a platform; `donated` ("monthly" | "once") only changes the page's greeting.
  function downloadUrl(platform, donated) {
    var p = parsePlatform(platform);
    if (!p) return null;
    return "download.html?platform=" + p + (donated === "monthly" || donated === "once" ? "&donated=" + donated : "");
  }

  // The platform remembered across the Stripe round trip, from its stored JSON, or null when absent,
  // malformed, unknown or older than a day.
  function pendingPlatform(raw, now) {
    if (!raw) return null;
    var data;
    try { data = JSON.parse(raw); } catch (e) { return null; }
    if (!data || typeof data.at !== "number" || now - data.at > PENDING_TTL_MS || now < data.at) return null;
    return parsePlatform(data.platform);
  }

  return { PLATFORMS: PLATFORMS, parsePlatform: parsePlatform, downloadUrl: downloadUrl, pendingPlatform: pendingPlatform, MIN_AMOUNT: MIN_AMOUNT, MAX_AMOUNT: MAX_AMOUNT, parseAmount: parseAmount, formatAmount: formatAmount, resolveLink: resolveLink, buttonLabel: buttonLabel };
});
