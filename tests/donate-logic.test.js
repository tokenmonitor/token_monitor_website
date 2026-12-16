const test = require("node:test");
const assert = require("node:assert/strict");
const d = require("../donate-logic.js");

const ONCE = "https://buy.stripe.com/once";
const M10 = "https://buy.stripe.com/m10";
const cfg = (over = {}) => ({ TIP_LINK: ONCE, MONTHLY_LINKS: { 5: "", 10: M10, 15: "", 25: "", 50: "" }, MONTHLY_CUSTOM_LINK: "", ...over });

test("parseAmount validates range and rounds to cents", () => {
  assert.equal(d.parseAmount("10"), 10);
  assert.equal(d.parseAmount(" 7.456 "), 7.46);
  for (const bad of ["", "abc", "0.5", "10001", "-3", "Infinity", null, undefined]) assert.equal(d.parseAmount(bad), null);
  assert.equal(d.parseAmount("1"), 1);
  assert.equal(d.parseAmount("10000"), 10000);
});

test("monthly preset uses its fixed link with no prefilled amount", () => {
  assert.deepEqual(d.resolveLink(cfg(), "monthly", 10), { ok: true, mode: "monthly", url: M10, amount: 10, fellBack: false });
});

test("monthly preset with no link is unavailable for monthly only", () => {
  assert.deepEqual(d.resolveLink(cfg(), "monthly", 5), { ok: false, reason: "unavailable", mode: "monthly" });
  assert.equal(d.resolveLink(cfg(), "once", 5).ok, true);
});

test("one time uses the tip link with prefilled_amount in cents", () => {
  const r = d.resolveLink(cfg(), "once", 25);
  assert.equal(r.url, `${ONCE}?prefilled_amount=2500`);
  assert.equal(r.mode, "once");
});

test("monthly custom falls back to one time without MONTHLY_CUSTOM_LINK", () => {
  const r = d.resolveLink(cfg(), "monthly", "custom", "12.5");
  assert.equal(r.mode, "once");
  assert.equal(r.fellBack, true);
  assert.equal(r.url, `${ONCE}?prefilled_amount=1250`);
});

test("monthly custom uses MONTHLY_CUSTOM_LINK when set", () => {
  const r = d.resolveLink(cfg({ MONTHLY_CUSTOM_LINK: "https://buy.stripe.com/sub" }), "monthly", "custom", "12");
  assert.equal(r.mode, "monthly");
  assert.equal(r.fellBack, false);
  assert.equal(r.url, "https://buy.stripe.com/sub?prefilled_amount=1200");
});

test("invalid custom amount is rejected; missing tip link is unavailable", () => {
  assert.deepEqual(d.resolveLink(cfg(), "once", "custom", "0"), { ok: false, reason: "invalid" });
  assert.deepEqual(d.resolveLink(cfg({ TIP_LINK: "" }), "once", 10), { ok: false, reason: "unavailable", mode: "once" });
});

test("buttonLabel reflects mode and amount", () => {
  assert.equal(d.buttonLabel("monthly", 10), "Support monthly ($10/mo)");
  assert.equal(d.buttonLabel("once", 10), "Give once ($10)");
  assert.equal(d.buttonLabel("once", 12.5), "Give once ($12.50)");
  assert.equal(d.buttonLabel("monthly", null), "Support monthly");
  assert.equal(d.buttonLabel("once", null), "Give once");
});

// --- download flow: remembering the installer across the Stripe round trip ---

test("parsePlatform accepts only the known platforms and maps the old macOS names to mac", () => {
  assert.equal(d.parsePlatform("mac"), "mac");
  assert.equal(d.parsePlatform("mac-rust"), "mac");
  assert.equal(d.parsePlatform("mac-swift"), "mac");
  assert.equal(d.parsePlatform("linux"), "linux");
  assert.equal(d.parsePlatform("android"), null);
  assert.equal(d.downloadUrl("linux", "once"), "download.html?platform=linux&donated=once");
  assert.equal(d.parsePlatform(null), null);
});

test("downloadUrl builds the download page URL and adds the donor greeting only for real modes", () => {
  assert.equal(d.downloadUrl("windows"), "download.html?platform=windows&via=support");
  assert.equal(d.downloadUrl("mac-swift", "monthly"), "download.html?platform=mac&donated=monthly");
  assert.equal(d.downloadUrl("mac", "<script>"), "download.html?platform=mac&via=support");
  assert.equal(d.downloadUrl("bogus"), null);
});

test("pendingPlatform returns a fresh remembered platform", () => {
  const now = 1_000_000;
  assert.equal(d.pendingPlatform(JSON.stringify({ platform: "windows", at: now - 5000 }), now), "windows");
  assert.equal(d.pendingPlatform(JSON.stringify({ platform: "linux", at: now - 5000 }), now), "linux");
});

test("pendingPlatform ignores stale, future, malformed, empty and unknown entries", () => {
  const now = 10 * 24 * 3600 * 1000;
  const day = 24 * 3600 * 1000;
  assert.equal(d.pendingPlatform(JSON.stringify({ platform: "windows", at: now - day - 1 }), now), null);
  assert.equal(d.pendingPlatform(JSON.stringify({ platform: "windows", at: now + 1000 }), now), null);
  assert.equal(d.pendingPlatform("not json", now), null);
  assert.equal(d.pendingPlatform(null, now), null);
  assert.equal(d.pendingPlatform(JSON.stringify({ platform: "evil", at: now }), now), null);
});

test("fresh update and direct download links show the support form first", () => {
  for (const platform of d.PLATFORMS) {
    assert.equal(d.supportUrl(new URLSearchParams({platform})), "support.html?download=" + platform);
  }
  assert.equal(d.supportUrl(new URLSearchParams("platform=mac-rust")), "support.html?download=mac");
  assert.equal(d.supportUrl(new URLSearchParams("platform=mac-swift")), "support.html?download=mac");
  assert.equal(d.supportUrl(new URLSearchParams()), "support.html?download=choose");
  assert.equal(d.supportUrl(new URLSearchParams("platform=bogus&donated=no")), "support.html?download=choose");
});

test("free and donor continuations reach the picker without a second ask", () => {
  for (const platform of [...d.PLATFORMS, "choose"]) {
    for (const mode of [undefined, "once", "monthly"]) {
      const url = new URL(d.downloadUrl(platform, mode), "https://tokenmon.xyz");
      assert.equal(url.pathname, "/download.html");
      assert.equal(url.searchParams.get("platform"), platform === "choose" ? null : platform);
      assert.equal(url.searchParams.get("donated"), mode || null);
      assert.equal(d.supportUrl(url.searchParams), null);
    }
  }
});

test("OS links continue without repeating the donation form even before download.js loads", () => {
  const html = require("node:fs").readFileSync(require.resolve("../download.html"), "utf8");
  for (const platform of d.PLATFORMS) {
    const href = d.downloadUrl(platform).replace("download.html", "").replace("&", "&amp;");
    assert.ok(html.includes(`href="${href}" data-os="${platform}"`));
  }
});
