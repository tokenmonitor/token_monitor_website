(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Provider cards: pool name and windows as each provider's panel shows them (sample values).
  const PROVIDER_CARDS = [
    { name: "ChatGPT", logo: "chatgpt.svg", color: "var(--chatgpt)", pool: "Mixed",
      text: "Codex limits vary by plan. This example shows both windows.",
      windows: [["5-Hour Window", 63], ["Weekly", 31]] },
    { name: "Claude", logo: "claude.svg", color: "var(--claude)", pool: "Mixed",
      text: "Five-hour and weekly limits, plus Claude Code cost estimates.",
      windows: [["5-Hour Window", 18], ["Weekly", 42]] },
    { name: "Gemini", logo: "gemini.svg", color: "var(--gemini)", pool: "Mixed",
      text: "Usage by model group from the Antigravity CLI.",
      windows: [["5-Hour Window", 0], ["Weekly", 12]] },
    { name: "Grok", logo: "grok.png", color: "var(--grok)", pool: "Weekly",
      text: "With The X Subscription, Grok, Grok Bot and Grok Build draw on one weekly pool.",
      segments: [["Grok", 14, "#1c61d1"], ["Grok Bot", 33, "#668cd1"], ["Grok Build", 19, "#8cc7ff"]] },
    { name: "Grok Bot", logo: "grokbot.svg", color: "var(--grokbot)", pool: "Weekly",
      text: "Weekly bot usage.",
      windows: [["Weekly", 21]] },
    { name: "Grok Build", logo: "cursor.svg", color: "var(--cursor)", pool: "Monthly",
      text: "Monthly usage by credit pool.",
      windows: [["Total", 57], ["Auto + Composer", 41]] },
    { name: "OpenCode Go", logo: "opencode.svg", color: "var(--opencode)", pool: "Mixed",
      text: "5-hour, weekly and monthly limits.",
      windows: [["5-Hour", 12], ["Weekly", 38], ["Monthly", 22]] },
    { name: "OpenRouter", logo: "openrouter.svg", color: "var(--openrouter)", pool: "Credits",
      text: "Account credits or a per-key cap.",
      windows: [["$18.00 of $75.00", 24]] },
  ];

  /* ---------- Nav ---------- */
  const nav = $("#nav");
  const onScroll = () => nav.classList.toggle("is-scrolled", window.scrollY > 8);
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  // Download dropdown in the nav: close on outside click or Escape.
  const dlMenu = $("#dlMenu");
  if (dlMenu) {
    document.addEventListener("click", (e) => { if (!dlMenu.contains(e.target)) dlMenu.open = false; });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") dlMenu.open = false; });
  }

  /* ---------- Download buttons: the visitor's OS first and highlighted ---------- */
  // Markup defaults to macOS; on Windows or Linux that button takes the primary style and goes first.
  if (window.TokenMonOS) {
    const os = window.TokenMonOS.detectPlatform(navigator.userAgentData && navigator.userAgentData.platform, navigator.userAgent);
    const platformOf = (a) => (/[?&]download=(\w+)/.exec(a.getAttribute("href") || "") || [])[1];
    if (os) {
      $$(".dlopts, .dlmenu__list").forEach((group) => {
        const links = $$(":scope > a[href*='download=']", group).map((a) => ({ el: a, platform: platformOf(a) }));
        if (!links.some((l) => l.platform === os)) return;
        const anchor = links[links.length - 1].el.nextSibling;
        window.TokenMonOS.orderForPlatform(links, os).forEach((l) => {
          group.insertBefore(l.el, anchor);
          if (l.el.classList.contains("btn")) {
            l.el.classList.toggle("btn--primary", l.platform === os);
            l.el.classList.toggle("btn--ghost", l.platform !== os);
          }
        });
      });
    }
  }

  /* ---------- Marquee ---------- */
  const marqueeRow = $("#marqueeRow");
  const chipList = PROVIDER_CARDS.map(p => [p.name, p.logo, p.color]);
  const chips = chipList
    .map(([n, logo, c]) => `<span class="chip" style="--c:${c}"><img src="assets/logos/${logo}" alt="" draggable="false">${n}</span>`)
    .join("");
  marqueeRow.innerHTML = chips + chips.replace(/class="chip"/g, 'class="chip" aria-hidden="true"');

  /* ---------- Provider grid ---------- */
  const meter = (label, pct) => `
    <div class="prov__win">
      <div class="prov__win-row"><span>${label}</span><b>${pct}%</b></div>
      <div class="prov__bar"><i style="--w:${pct}%"></i></div>
    </div>`;
  const segments = (segs) => {
    const used = segs.reduce((a, [, v]) => a + v, 0);
    return `
      <div class="prov__win">
        <div class="prov__win-row"><span>Weekly pool</span><b>${used}%</b></div>
        <div class="prov__segs">${segs.map(([, v, c]) => `<i style="--w:${v}%;--sc:${c}"></i>`).join("")}</div>
        <div class="prov__legend">${segs.map(([n, v, c]) => `<span><i style="--sc:${c}"></i>${n} ${v}%</span>`).join("")}</div>
      </div>`;
  };
  $("#providerGrid").innerHTML = PROVIDER_CARDS.map((p, i) => `
    <article class="prov" data-reveal style="--c:${p.color};--d:${(i % 4) * 70}ms">
      <div class="prov__head">
        <span class="prov__logo"><img src="assets/logos/${p.logo}" alt="" draggable="false"></span>
        <div class="prov__id"><h3>${p.name}</h3><small>${p.pool}</small></div>
      </div>
      <p>${p.text}</p>
      <div class="prov__wins">${p.segments ? segments(p.segments) : p.windows.map(([l, v]) => meter(l, v)).join("")}</div>
    </article>`).join("");

  /* ---------- Overview hourly chart (6am to 10pm, stacked like the app) ---------- */
  const SERIES = [["Grok", "var(--grok)"], ["Claude", "var(--claude)"], ["Go", "var(--opencode)"]];
  let seed = 7;
  const rand = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const hourRows = [];
  for (let h = 6; h <= 22; h++) {
    const busy = Math.exp(-Math.pow((h - 14) / 3.8, 2));
    hourRows.push(SERIES.map((_, k) => (busy > 0.07 ? busy * (0.45 + rand()) * (1 - k * 0.14) : 0)));
  }
  const maxHour = Math.max(...hourRows.map((r) => r.reduce((a, b) => a + b, 0)));
  const AXIS = { 6: "6", 9: "9", 12: "12", 15: "3", 18: "6", 22: "10" };
  $("#hourly").innerHTML = hourRows.map((acts, k) => {
    const total = acts.reduce((a, b) => a + b, 0);
    const fill = total ? Math.max(4, (total / maxHour) * 100) : 0;
    const segs = acts.map((a, j) => (a ? `<b style="--c:${SERIES[j][1]};flex:${a.toFixed(3)}"></b>` : "")).join("");
    return `<div class="viz-hours__col">
      <div class="viz-hours__stem">${fill ? `<div class="viz-hours__fill" style="height:${fill.toFixed(1)}%;--i:${k * 35}ms">${segs}</div>` : "<span></span>"}</div>
      <small>${AXIS[k + 6] ?? ""}</small>
    </div>`;
  }).join("");
  $("#hourlyLegend").innerHTML = SERIES.map(([n, c]) => `<span><i style="--c:${c}"></i>${n}</span>`).join("");

  /* ---------- Daily Budget visual: Usage | Forecast (same rules as the app) ---------- */
  const BUDGET_DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
  const BUDGET = [21, 19, 20]; // three days in, ~17% over pace
  const daily = 100 / 7;
  const spent = BUDGET.reduce((a, b) => a + b, 0);
  const earned = daily * BUDGET.length;
  const overflow = Math.max(0, spent - earned);
  const pctLabel = (p) => `${Math.max(0, Math.round(p))}%`;
  const pour = (() => {
    const future = BUDGET_DAYS.length - BUDGET.length;
    const bars = Array.from({ length: future }, () => ({ eaten: 0, free: daily }));
    let left = overflow;
    for (let i = bars.length - 1; i >= 0; i--) {
      const eaten = Math.min(daily, left);
      left -= eaten;
      bars[i] = { eaten, free: daily - eaten };
    }
    return bars;
  })();
  let budgetMode = "forecast";
  const budgetViz = $("#budgetViz");
  const renderBudgetViz = () => {
    const stems = BUDGET_DAYS.map((d, i) => {
      const measured = BUDGET[i];
      if (measured !== undefined) {
        const h = Math.min(100, Math.max(9, (measured / daily) * 100));
        return `<div class="viz-budget__day">
          <div class="viz-budget__track"><i style="--h:${h}%;--i:${i * 60}ms"></i></div>
          <b>${pctLabel(measured)}</b><small>${d}</small>
        </div>`;
      }
      const f = pour[i - BUDGET.length];
      if (budgetMode === "usage") {
        return `<div class="viz-budget__day is-future">
          <div class="viz-budget__track"></div>
          <b>0%</b><small>${d}</small>
        </div>`;
      }
      const clear = f.eaten <= 0.05;
      const tone = clear ? "" : (f.free <= 0.05 ? "risk" : "warning");
      const h = f.eaten > 0.05 ? Math.min(100, Math.max(9, (f.eaten / daily) * 100)) : 0;
      const tip = clear
        ? `Full ${pctLabel(daily)} allowance free`
        : `${pctLabel(f.eaten)} used by earlier days · ${pctLabel(f.free)} left`;
      return `<div class="viz-budget__day is-future${tone ? ` ${tone}` : ""}" title="${tip}">
        <div class="viz-budget__track">${h ? `<i class="is-pour" style="--h:${h}%;--i:${i * 60}ms;--pour:${tone === "risk" ? "var(--risk)" : "var(--warning)"}"></i>` : ""}</div>
        <b${clear ? ' style="opacity:0.5"' : ""}>${pctLabel(f.eaten)}</b><small>${d}</small>
      </div>`;
    }).join("");
    budgetViz.innerHTML = `
      <div class="viz-budget__head">
        <span>Daily budget</span><b>${daily.toFixed(1)}%</b>
        <span class="viz-budget__mode" role="group" aria-label="Budget view">
          <button type="button" data-budget-view="usage" aria-pressed="${budgetMode === "usage"}">Usage</button>
          <button type="button" data-budget-view="forecast" aria-pressed="${budgetMode === "forecast"}">Forecast</button>
        </span>
      </div>
      <div class="viz-budget__stems">${stems}</div>
      <div class="viz-budget__foot">Over by ${overflow.toFixed(1)}%: ease off to last all week</div>`;
  };
  renderBudgetViz();
  budgetViz.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-budget-view]");
    if (!btn || btn.getAttribute("aria-pressed") === "true") return;
    budgetMode = btn.dataset.budgetView;
    const wasIn = budgetViz.closest(".card")?.classList.contains("is-in");
    renderBudgetViz();
    if (wasIn) budgetViz.querySelectorAll(".viz-budget__track i").forEach((el) => { el.style.transform = "scaleY(1)"; });
  });

  /* ---------- Reveal on scroll ---------- */
  const countUp = (el) => {
    const target = parseFloat(el.dataset.count);
    const prefix = el.dataset.prefix || "";
    const decimals = (el.dataset.count.split(".")[1] || "").length;
    if (reduceMotion) { el.textContent = prefix + target.toFixed(decimals); return; }
    const start = performance.now();
    const dur = 1400;
    const step = (t) => {
      const k = Math.min(1, (t - start) / dur);
      const eased = 1 - Math.pow(1 - k, 4);
      el.textContent = prefix + (target * eased).toFixed(decimals);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  const revealer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const target = entry.target;
      target.classList.add("is-in");
      // Drop the stagger once revealed so hover responds immediately.
      const delay = parseFloat(getComputedStyle(target).getPropertyValue("--d")) || 0;
      setTimeout(() => target.style.setProperty("--d", "0ms"), delay + 950);
      $$("[data-count]", entry.target).forEach(countUp);
      revealer.unobserve(entry.target);
    });
  }, { threshold: 0.15, rootMargin: "0px 0px -40px 0px" });
  $$("[data-reveal]").forEach((el) => revealer.observe(el));

  /* ---------- Card spotlight ---------- */
  $$("[data-spot]").forEach((el) => {
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - r.left}px`);
      el.style.setProperty("--my", `${e.clientY - r.top}px`);
    });
  });

  /* ---------- Mascot eyes follow the pointer ---------- */
  const bigMascot = $("#bigMascot");
  const eyes = $$("#eyes .eye");
  let eyeFrame = 0;
  window.addEventListener("pointermove", (e) => {
    if (reduceMotion || eyeFrame) return;
    eyeFrame = requestAnimationFrame(() => {
      eyeFrame = 0;
      const r = bigMascot.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) return;
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height * 0.5);
      const dist = Math.hypot(dx, dy) || 1;
      const reach = Math.min(1, dist / 400);
      const x = (dx / dist) * 9 * reach;
      const y = (dy / dist) * 5 * reach;
      eyes.forEach((eye) => { eye.style.transform = `translate(${x}px, ${y}px)`; });
    });
  }, { passive: true });

  /* ---------- Copy button ---------- */
  $$("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copy);
        btn.textContent = "Copied";
        btn.classList.add("is-done");
      } catch {
        btn.textContent = "Select & copy";
      }
      setTimeout(() => { btn.textContent = "Copy"; btn.classList.remove("is-done"); }, 1800);
    });
  });

})();
