(() => {
  "use strict";

  // One-time gifts: Stripe Payment Link set to "Customers choose what to pay" (USD).
  // Its after-payment redirect should point to support.html?thanks=1&mode=once.
  const TIP_LINK = "https://buy.stripe.com/3cI14n4jX4zA6716jU9k400";

  // Monthly gifts: Stripe recurring Payment Links have a FIXED price, so each preset needs its
  // own link. In the Stripe dashboard (Payment Links > New) create one product per preset with a
  // recurring monthly price in USD (5, 10, 15, 25, 50), then paste each buy.stripe.com URL below.
  // Set each link's after-payment redirect to support.html?thanks=1&mode=monthly (Stripe redirect
  // URLs are fixed per link; the page also remembers the mode locally if the query is missing).
  // Empty string = not created yet: monthly is then reported as "not switched on" for that amount.
  const MONTHLY_LINKS = {
    5: "https://buy.stripe.com/3cIdR9dUxd667b50ZA9k401",
    10: "https://buy.stripe.com/bJe6oH6s5aXYdzt8s29k402",
    15: "https://buy.stripe.com/bJeeVdg2Ffee8f95fQ9k403",
    25: "https://buy.stripe.com/8x214n2bP4zAbrlbEe9k404",
    50: "https://buy.stripe.com/7sY14neYB6HI0MH7nY9k405",
  };

  // Optional: a recurring Payment Link where the customer chooses the price, if Stripe allows it
  // for your account. Used for monthly "Other" with prefilled_amount. Leave "" otherwise, and
  // "Other" falls back to a one-time gift with a clear message.
  const MONTHLY_CUSTOM_LINK = "";

  const CONFIG = { TIP_LINK, MONTHLY_LINKS, MONTHLY_CUSTOM_LINK };
  const PRESETS = [5, 10, 15, 25, 50];
  const DEFAULT_PRESET = 10;
  const MODE_KEY = "tokenmon.giftMode";
  const donate = window.TokenMonDonate;

  const $ = (sel) => document.querySelector(sel);
  const store = {
    get: () => { try { return window.sessionStorage.getItem(MODE_KEY); } catch (e) { return null; } },
    set: (v) => { try { window.sessionStorage.setItem(MODE_KEY, v); } catch (e) { /* storage may be blocked */ } },
  };

  const PENDING_KEY = "tokenmon.pendingDownload";
  const pending = {
    get: () => { try { return window.localStorage.getItem(PENDING_KEY); } catch (e) { return null; } },
    set: (platform) => { try { window.localStorage.setItem(PENDING_KEY, JSON.stringify({ platform, at: Date.now() })); } catch (e) { /* storage may be blocked */ } },
    clear: () => { try { window.localStorage.removeItem(PENDING_KEY); } catch (e) { /* storage may be blocked */ } },
  };

  const nav = $("#nav");
  if (nav) {
    const onScroll = () => nav.classList.toggle("is-scrolled", window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  const params = new URLSearchParams(window.location.search);
  if (params.has("thanks") && $("#tipThanks")) {
    const mode = params.get("mode") || store.get();
    // The Stripe redirect is fixed per link, so the platform picked at the start of the flow was
    // remembered here. Return to the installer chooser for that platform.
    const platform = donate && donate.pendingPlatform(pending.get(), Date.now());
    if (platform) {
      pending.clear();
      window.location.replace(donate.downloadUrl(platform, mode));
      return;
    }
    if (donate) $("#tipThanksDownload").href = donate.downloadUrl("choose", mode);
    if (mode === "monthly") {
      $("#tipThanksTitle").innerHTML = "Thank you for<br><em>supporting monthly.</em>";
      $("#tipThanksLede").textContent =
        "Stripe has emailed you a receipt, with a link to manage or cancel your monthly gift any time. TokenMon stays free and open source, and support like yours keeps it that way.";
    } else if (mode === "once") {
      $("#tipThanksTitle").innerHTML = "Thanks for the coffee.<br><em>It means a lot.</em>";
    }
    $("#tipAsk").hidden = true;
    $("#tipThanks").hidden = false;
    return;
  }

  // Arriving from a Download button: offer to chip in, then continue to the installer chooser.
  const wanted = donate && donate.parsePlatform(params.get("download"));
  if (params.has("download") && $("#tipSkip")) {
    if (donate) $("#tipSkipLink").href = donate.downloadUrl(wanted || "choose");
    $("main").classList.add("tip--download");
    // The page is already the download step: hide the header Download button so it can't send people elsewhere.
    const navActions = document.querySelector(".nav__actions");
    if (navActions) navActions.style.display = "none";
    $("#tipHeadSupport").hidden = true;
    $("#tipHeadDownload").hidden = false;
    $("#tipLedeDownload").hidden = false;
    $("#tipSkip").hidden = false;
  }

  const form = $("#tipForm");
  if (!form || !donate) return;
  const presets = $("#tipPresets");
  const custom = $("#tipCustom");
  const customInput = $("#tipCustomInput");
  const go = $("#tipGo");
  const error = $("#tipError");
  const note = $("#tipNote");

  const NOTES = {
    monthly: "Monthly gifts renew each month and you can cancel any time from the link in your Stripe receipt. You'll pay on Stripe's secure checkout page. TokenMon never sees your card details.",
    once: "One time means a single payment, no subscription. You'll pay on Stripe's secure checkout page, where you can still change the amount. TokenMon never sees your card details.",
  };

  const option = (value, label, checked) => `
    <label class="tip__option">
      <input type="radio" name="amount" value="${value}"${checked ? " checked" : ""}>
      <span>${label}</span>
    </label>`;
  presets.innerHTML =
    PRESETS.map((n) => option(n, `$${n}`, n === DEFAULT_PRESET)).join("") + option("custom", "Other", false);

  const mode = () => form.querySelector('input[name="mode"]:checked').value;
  const selected = () => presets.querySelector("input:checked").value;
  const choice = () => (selected() === "custom" ? "custom" : Number(selected()));
  const amount = () => donate.parseAmount(selected() === "custom" ? customInput.value : selected());

  const showError = (text) => { error.textContent = text; error.hidden = false; };

  const render = () => {
    const isCustom = selected() === "custom";
    custom.hidden = !isCustom;
    go.textContent = donate.buttonLabel(mode(), amount());
    note.textContent = NOTES[mode()];
    error.hidden = true;
    if (isCustom && mode() === "monthly" && !MONTHLY_CUSTOM_LINK) {
      showError("Custom amounts can't be set up as a monthly gift yet, so this will be a one-time gift. Pick a preset for monthly.");
      go.textContent = donate.buttonLabel("once", amount());
    }
  };

  form.addEventListener("change", (event) => {
    render();
    if (event.target.value === "custom") customInput.focus();
  });
  customInput.addEventListener("input", render);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const result = donate.resolveLink(CONFIG, mode(), choice(), customInput.value);
    if (!result.ok && result.reason === "invalid") {
      showError(`Enter an amount between ${donate.formatAmount(donate.MIN_AMOUNT)} and ${donate.formatAmount(donate.MAX_AMOUNT)}.`);
      return;
    }
    if (!result.ok) {
      showError(result.mode === "monthly"
        ? "Monthly support isn't switched on yet for that amount. Try another amount, or switch to One time."
        : "Payments aren't switched on yet. Please check back soon.");
      return;
    }
    // Remember a destination only when leaving for checkout. Free downloads
    // must not redirect a later, unrelated donation to the wrong platform.
    if (wanted) pending.set(wanted);
    else pending.clear();
    store.set(result.mode);
    window.location.assign(result.url);
  });

  render();
})();
