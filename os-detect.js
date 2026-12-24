/* Which desktop the visitor is on, so the page can put that download first.
 * Works in the browser (window.TokenMonOS) and in node (module.exports). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TokenMonOS = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // "mac", "windows" or "linux" from navigator.userAgentData.platform (hint) and navigator.userAgent,
  // or null for phones, tablets, ChromeOS and anything unknown. Android and ChromeOS report Linux in
  // their user agent, but TokenMon's Linux builds do not run there.
  function detectPlatform(hint, userAgent) {
    var h = String(hint || "").toLowerCase();
    var ua = String(userAgent || "").toLowerCase();
    if (/android|iphone|ipad|ipod|cros/.test(ua) || h === "android" || h === "chrome os" || h === "chromeos") return null;
    if (h === "macos" || h === "windows" || h === "linux") return h === "macos" ? "mac" : h;
    if (/windows/.test(ua)) return "windows";
    if (/macintosh|mac os x/.test(ua)) return "mac";
    if (/linux|x11|freebsd|openbsd/.test(ua)) return "linux";
    return null;
  }

  // The download buttons in their new order, detected platform first; the rest keep their order.
  // items: [{ platform }...]. Returns the same items, reordered, or the original order when platform is null.
  function orderForPlatform(items, platform) {
    if (!platform) return items.slice();
    var first = items.filter(function (it) { return it.platform === platform; });
    var rest = items.filter(function (it) { return it.platform !== platform; });
    return first.concat(rest);
  }

  return { detectPlatform: detectPlatform, orderForPlatform: orderForPlatform };
});
