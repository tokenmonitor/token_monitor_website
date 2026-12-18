// Live preview of the TokenMon menu bar dropdown.
//
// Each panel follows the layout of its view in the app (ProviderSwitcherView,
// PanelCard, SlimUsageTrack, DailyBudgetBarsView, MetricStatGrid, OverviewPanelView).
// Usage figures are sample values; dates are computed from today.
(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DAY = 86400000;

  /* ---------- Colours (ProviderAccent at 0.85, as ProviderColors uses) ---------- */
  const C = {
    grok: "rgb(28 97 209 / 0.85)",
    cursor: "rgb(46 135 97 / 0.85)",
    opencode: "rgb(255 140 0 / 0.85)",
    claude: "rgb(217 120 87 / 0.85)",
    chatgpt: "rgb(41 133 117 / 0.85)",
    openrouter: "rgb(115 92 230 / 0.85)",
    grokbot: "rgb(97 107 128 / 0.85)",
    gemini: "rgb(66 133 245 / 0.85)",
  };
  // Grok product palette (ProductColor).
  const P = {
    chat: "rgb(28 97 209)",
    build: "rgb(140 199 255)",
    api: "rgb(56 82 122)",
    imagine: "rgb(191 230 255)",
  };

  const LOGO = {
    gemini: "assets/logos/gemini.svg",
    grok: "assets/logos/grok.svg",
    cursor: "assets/logos/cursor.svg",
    opencode: "assets/logos/opencode.svg",
    claude: "assets/logos/claude.svg",
    chatgpt: "assets/logos/chatgpt.svg",
    openrouter: "assets/logos/openrouter.svg",
    grokbot: "assets/logos/grokbot.svg",
    tokenmon: "assets/logos/tokenmon-mark.png",
  };

  // Same monochrome glyphs as the desktop panel.
  const icon = name => `<img class="tm-icon" src="assets/icons/${name}.svg" alt="" draggable="false">`;
  const controls = `<a class="tm-heart" href="support.html" aria-label="Support TokenMon" title="Donate"><span class="heart-icon" aria-hidden="true"></span></a><a class="tm-board" href="/leaderboard" aria-label="TokenMon Leaderboard" title="Send leaderboard report"><svg viewBox="0 0 200 200" aria-hidden="true"><path class="tm-board-star" d="M100 18l9.4 19.1 21.1 3.1-15.3 14.9 3.6 21-18.8-9.9-18.8 9.9 3.6-21-15.3-14.9 21.1-3.1Z"/><g fill="currentColor"><rect x="72" y="88" width="56" height="94" rx="10"/><rect x="14" y="118" width="54" height="64" rx="10"/><rect x="132" y="138" width="54" height="44" rx="10"/></g></svg></a>${icon("gear")}${icon("power")}`;

  /* ---------- Dates (Format.resetCaption: "EEE dd MMMM h:mma") ---------- */
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const at = (d, h, m = 0) => { const x = new Date(d); x.setHours(h, m, 0, 0); return x; };
  const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const MON3 = MONTHS.map((m) => m.slice(0, 3));
  const pad = (n) => String(n).padStart(2, "0");
  const resetCaption = (d) => {
    const h = d.getHours() % 12 || 12;
    return `Resets ${WD[d.getDay()]} ${pad(d.getDate())} ${MONTHS[d.getMonth()]} ${h}:${pad(d.getMinutes())}${d.getHours() < 12 ? "am" : "pm"}`;
  };
  const rangeLabel = (first, last) => first.getMonth() === last.getMonth()
    ? `${MONTHS[first.getMonth()]} ${first.getDate()} – ${last.getDate()}`
    : `${MONTHS[first.getMonth()]} ${first.getDate()} – ${MON3[last.getMonth()]} ${last.getDate()}`;
  const nextHour = (hours) => { const d = new Date(); d.setMinutes(0, 0, 0); return new Date(d.getTime() + hours * 3600000); };

  /* ---------- Small builders ---------- */
  const img = (src, cls = "") => `<img src="${src}" alt="" class="${cls}" draggable="false">`;
  const card = (inner) => `<div class="tm-card">${inner}</div>`;
  const section = (title) => `<div class="tm-section">${title}</div>`;
  const sectionRow = (title, trailing) =>
    `<div class="tm-section-row">${section(title)}<span class="tm-spacer"></span>${trailing ? `<span class="tm-digit">${trailing}</span>` : ""}</div>`;
  const signOut = (resets = 0) => `<div class="tm-signout">
    ${resets ? `<span class="tm-resets">Resets available ${resets}</span>` : ""}
    ${icon("person-badge-minus")}</div>`;

  const header = (provider, title, meta) => `
    <div class="tm-hrow">
      <span class="tm-hlabel">${img(LOGO[provider])}<span class="tm-title">${title}</span></span>
      <span class="tm-spacer"></span>
      ${meta ? `<span class="tm-meta">${meta}</span>` : ""}
      ${controls}
    </div>`;

  const bar = (pct, color) => `<div class="tm-bar"><i style="--c:${color}" data-w="${pct}"></i></div>`;

  const track = (label, pct, color, caption, showsLabel = true) => `
    <div class="tm-track">
      ${showsLabel ? `<div class="tm-track__row"><span class="tm-digit">${label}</span><span class="tm-digit">${Math.round(pct)}% Used</span></div>` : ""}
      ${bar(pct, color)}
      ${caption ? `<div class="tm-reset">${caption}</div>` : ""}
    </div>`;

  // Usage | Forecast is shared across every provider panel (resets to Usage on reload).
  let budgetView = "usage";
  const offsets = new Map();
  const weekly = 100 / 7;
  const earlierDays = [8, 3, 2, 8, 15, 19, 8];
  const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  const dayIndex = (first, d) => Math.round((d - first) / DAY);

  // Matches tokenmon-ui percent_label: round, floor at 0.
  const pctLabel = (p) => `${Math.max(0, Math.round(p))}%`;

  // Daily Budget: first bar = first day of the provider window, exactly 7 bars.
  // Usage: past/today = spent; days ahead = empty 0%.
  // Forecast: same past bars; days ahead = pour-over last-day-first (app common.rs).
  const budgetCard = ({ id, first, values, used, daily = weekly, accent, groupLabel = "", laterDays = 0 }) => {
    const offset = offsets.get(id) || 0;
    const current = offset === 0;
    const view = current ? budgetView : "usage";
    const pageFirst = addDays(first, -7 * offset);
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = addDays(pageFirst, i);
      const future = d > today;
      let spent = 0;
      if (current) {
        const idx = dayIndex(first, d);
        if (idx >= 0 && idx < values.length) spent = values[idx] ?? 0;
      } else if (!future) {
        spent = earlierDays[i] ?? 0;
      }
      return { d, spent, future, isToday: sameDay(d, today), eaten: 0 };
    });
    const elapsed = days.filter((x) => !x.future).length || 1;
    const earned = daily * elapsed;
    const overflow = Math.max(0, used - earned);
    const headroom = earned - used;
    const period = daily === weekly ? "week" : "month";
    const pace = headroom < 0 ? `Over by ${overflow.toFixed(1)}%: ease off to last all ${period}`
      : headroom < 0.05 ? "On pace: nothing extra to use today"
      : `Use up to ${headroom.toFixed(1)}% more today to last all ${period}`;
    const todaySpent = days.find((x) => x.isToday)?.spent ?? 0;
    const usedFrac = headroom <= 0 ? 1 : todaySpent / daily;
    const tone = usedFrac >= 1 ? "risk" : usedFrac >= 0.8 ? "warning" : "good";

    // Pour overspend into later_days of a monthly page first, then last bar backwards.
    if (current) {
      let left = Math.max(0, overflow - daily * laterDays);
      for (let i = days.length - 1; i >= 0; i--) {
        if (!days[i].future) break;
        const eaten = Math.min(daily, left);
        left -= eaten;
        days[i].eaten = eaten;
      }
    }

    const stems = days.map((day, i) => {
      let fill = 0;
      let fillColor = accent;
      let label = "0%";
      let labelTone = "";
      let opacity = 1;
      let forecastFill = false;
      let tip = "";
      if (!day.future) {
        // Usage and Forecast share the measured bars.
        const frac = day.spent / daily;
        fill = day.spent > 0.05 ? Math.min(68, Math.max(6, 68 * frac)) : 0;
        label = pctLabel(day.spent);
      } else if (view === "usage") {
        opacity = 0.5;
        label = "0%";
      } else {
        // Forecast: label = eaten % (used by earlier days); fill height unchanged.
        const free = Math.max(0, daily - day.eaten);
        fill = day.eaten > 0.05 ? Math.min(68, Math.max(6, 68 * day.eaten / daily)) : 0;
        fillColor = free <= 0.05 ? "var(--risk)" : "var(--warning)";
        label = pctLabel(day.eaten);
        if (day.eaten <= 0.05) {
          opacity = 0.5;
          tip = `Full ${pctLabel(daily)} allowance free`;
        } else {
          opacity = 0.9;
          labelTone = free <= 0.05 ? "risk" : "warning";
          tip = `${pctLabel(day.eaten)} used by earlier days · ${pctLabel(free)} left`;
        }
        forecastFill = fill > 0;
      }
      const fillStyle = forecastFill
        ? `--c:color-mix(in srgb, ${fillColor} 27%, var(--mac-card));--h:${fill}px;--i:${i * 45}ms`
        : `--c:${fillColor};--h:${fill}px;--i:${i * 45}ms`;
      const futureClass = day.future ? ` is-future${labelTone ? ` ${labelTone}` : ""}` : "";
      const tipAttr = tip ? ` title="${tip}"` : "";
      return `<div class="tm-stem${futureClass}${day.isToday ? " is-today" : ""}" data-day="${day.future ? (view === "forecast" ? "forecast" : "usage-future") : "usage"}"${tipAttr}>
        <div class="tm-stem__track">${fill ? `<i style="${fillStyle}"></i>` : ""}</div>
        <div class="tm-stem__labels" style="opacity:${opacity}"><span class="tm-stem__pct">${label}</span><span>${WD[day.d.getDay()].slice(0, 2)}</span></div>
      </div>`;
    }).join("");

    const subtitle = groupLabel ? `<div class="tm-caption">${groupLabel}</div>` : "";
    return `<div class="tm-card" data-budget="${id}">
      <div class="tm-section-row">${section("Daily Budget")}<span class="tm-digit">${daily.toFixed(1)}%</span><span class="tm-spacer"></span>
        <div class="tm-mode" role="group" aria-label="Budget view">
          <button type="button" data-view="usage" aria-pressed="${view === "usage"}" title="What was used each day; days ahead stay empty">Usage</button>
          <button type="button" data-view="forecast" aria-pressed="${view === "forecast"}" ${current ? "" : "disabled"} title="${current ? "How much of each day ahead is already used up" : "Forecast applies to the current window"}">Forecast</button>
        </div>
      </div>
      ${subtitle}
      <div class="tm-nav">
        <button type="button" data-page="1" aria-label="Previous week" ${offset >= 1 ? "disabled" : ""}>${icon("chevron-left")}</button>
        <b class="tm-digit">${rangeLabel(pageFirst, addDays(pageFirst, 6))}</b>
        <button type="button" data-page="-1" aria-label="Next week" ${current ? "disabled" : ""}>${icon("chevron-right")}</button>
      </div>
      <div class="tm-stems">${stems}</div>
      ${current ? `<div class="tm-pace ${tone}">${pace}</div>` : ""}
    </div>`;
  };

  /* ---------- Sample snapshots (relative to today; several over pace so Forecast pours) ---------- */
  const M = 100 / 30;

  // Same shape as tokenmon-ui forecast_pours_overspend_into_the_last_day_first:
  // three days in, ~17% over pace → last day full (14%), previous partial, earlier clear (0%).
  const claudeReset = at(addDays(today, 4), 1);
  const claudeFirst = addDays(today, -2);
  const claude = { five: 30, week: 60, values: [21, 19, 20], first: claudeFirst };

  const grokReset = at(addDays(today, 3), 16);
  const grokFirst = addDays(today, -3);
  const grok = { used: 71, products: [["Chat", 38, P.chat], ["Build", 21, P.build], ["API", 8, P.api], ["Imagine", 4, P.imagine]], values: [17, 22, 14, 18], first: grokFirst };

  const cursorStart = addDays(today, -18);
  const cursorReset = at(addDays(today, 12), 9);
  const cursorPage = Math.floor(Math.round((today - cursorStart) / DAY) / 7);
  const cursorFirst = addDays(cursorStart, cursorPage * 7);
  const cursorElapsed = dayIndex(cursorFirst, today) + 1;
  const cursorWeek = [3.1, 4.6, 2.2, 3.8, 5.1, 1.4, 2.9];
  const cursorCycleEnd = addDays(cursorStart, 29);
  const cursorPageEnd = addDays(cursorFirst, 6);
  const cursorLater = Math.max(0, dayIndex(cursorPageEnd, cursorCycleEnd));
  const cursor = {
    pools: [["Total", 57], ["Auto + Composer", 41], ["API (Other Models)", 16]],
    values: cursorWeek.slice(0, cursorElapsed),
    first: cursorFirst,
    laterDays: cursorLater,
  };

  // On pace: Forecast future labels stay at 0% (nothing eaten into the days ahead).
  const grokbotReset = at(addDays(today, 6), 12, 25);
  const grokbotFirst = addDays(today, -1);
  // Source split matches the app Usage Breakdown (most used first), including Bot to Bot.
  const grokbot = {
    used: 21,
    values: [11, 10],
    first: grokbotFirst,
    breakdown: [
      ["Routines", 8, "rgb(102 143 209)"],
      ["You", 7, "rgb(77 89 115)"],
      ["Bot to Bot", 4, "rgb(107 173 179)"],
      ["Group chats", 2, "rgb(153 133 199)"],
    ],
  };

  const chatgpt = { week: 55, values: [18, 22, 15], first: addDays(today, -2), reset: at(addDays(today, 5), 6, 25) };

  const gemini = {
    name: "Gemini Models", five: 0, week: 60, first: addDays(today, -2),
    values: [21, 19, 20], reset: at(addDays(today, 4), 10),
  };

  /* ---------- Panels ---------- */
  const PANELS = {
    grok: () => `
      ${header("grok", "SuperGrok")}
      ${card(`
        ${sectionRow("Usage Pool Weekly", `${grok.used}% Used`)}
        ${bar(grok.used, C.grok)}
        <div class="tm-reset">${resetCaption(grokReset)}</div>`)}
      ${card(`
        ${section("Usage Breakdown")}
        <div class="tm-seg">${grok.products.map(([, v, c]) => `<i style="--c:${c}" data-w="${v * 100 / grok.used}"></i>`).join("")}</div>
        <div class="tm-cats">${grok.products.map(([n, v, c]) => `<span class="tm-cat tm-body"><i style="--c:${c}"></i><b>${n}</b><span class="tm-digit">${v}%</span></span>`).join("")}</div>`)}
      ${budgetCard({ id: "grok", first: grok.first, values: grok.values, used: grok.used, accent: C.grok })}
      ${signOut()}`,

    grokbot: () => `
      ${header("grokbot", "Grokbot")}
      ${card(`${sectionRow("Usage Pool Weekly", `${grokbot.used}% Used`)}
        <div class="tm-caption">via Cursor</div>
        ${track("Weekly", grokbot.used, C.grokbot, resetCaption(grokbotReset), false)}`)}
      ${card(`
        ${section("Usage Breakdown")}
        <div class="tm-seg">${grokbot.breakdown.map(([, v, c]) => `<i style="--c:${c}" data-w="${v * 100 / grokbot.used}"></i>`).join("")}<i class="is-rest"></i></div>
        <div class="tm-cats">${grokbot.breakdown.map(([n, v, c]) => `<span class="tm-cat tm-body"><i style="--c:${c}"></i><b>${n}</b><span class="tm-digit">${v}%</span></span>`).join("")}</div>`)}
      ${budgetCard({ id: "grokbot", first: grokbot.first, values: grokbot.values, used: grokbot.used, accent: C.grokbot })}
      ${signOut()}`,

    cursor: () => `
      ${header("cursor", "Cursor", "Cursor Pro")}
      ${card(`${section("Usage Pool Monthly")}${cursor.pools.map(([l, v]) => track(l, v, C.cursor, resetCaption(cursorReset))).join("")}`)}
      ${budgetCard({ id: "cursor", first: cursor.first, values: cursor.values, used: 57, daily: M, accent: C.cursor, laterDays: cursor.laterDays })}
      ${signOut()}`,

    claude: () => `
      ${header("claude", "Claude")}
      ${card(`${section("Usage Pool Mixed")}
        ${track("5-Hour Window", claude.five, C.claude, resetCaption(nextHour(2)))}
        ${track("Weekly", claude.week, C.claude, resetCaption(claudeReset))}`)}
      ${budgetCard({ id: "claude", first: claude.first, values: claude.values, used: claude.week, accent: C.claude })}
      ${signOut(2)}`,

    chatgpt: () => `
      ${header("chatgpt", "ChatGPT", "Prolite")}
      ${card(`${section("Usage Pool Weekly")}
        ${track("Weekly", chatgpt.week, C.chatgpt, resetCaption(chatgpt.reset))}`)}
      ${budgetCard({ id: "chatgpt", first: chatgpt.first, values: chatgpt.values, used: chatgpt.week, accent: C.chatgpt })}
      ${signOut(1)}`,

    gemini: () => `
      ${header("gemini", "Gemini")}
      ${card(`${section(gemini.name)}
        ${track("5-Hour Window", gemini.five, C.gemini, resetCaption(nextHour(3)))}
        ${track("Weekly", gemini.week, C.gemini, resetCaption(gemini.reset))}`)}
      ${budgetCard({ id: "gemini", first: gemini.first, values: gemini.values, used: gemini.week, accent: C.gemini })}`,
  };

  /* ---------- Switcher: two rows of three (no All / overview) ---------- */
  const TABS = [
    ["grok", "Grok"], ["grokbot", "Grokbot"], ["cursor", "Cursor"],
    ["claude", "Claude"], ["chatgpt", "ChatGPT"], ["gemini", "Gemini"],
  ];
  const tabsEl = $("#tmTabs");
  const content = $("#tmContent");
  const desk = $("#desk");
  const panel = $("#tmPanel");
  const stage = desk.closest(".stage");
  const ACCENT = { gemini: C.gemini, grok: "var(--grok)", cursor: "var(--cursor)", claude: "var(--claude)", chatgpt: "var(--chatgpt)", grokbot: "var(--grokbot)" };

  const rows = [];
  for (let i = 0; i < TABS.length; i += 3) rows.push(TABS.slice(i, i + 3));
  tabsEl.innerHTML = rows.map((row) => `<div class="tm-switcher__row">${row.map(([id, label]) => `
    <button class="tm-tab" type="button" role="tab" aria-selected="false" data-id="${id}">
      ${img(LOGO[id])}<span>${label}</span>
    </button>`).join("")}</div>`).join("");
  const tabEls = Array.from(tabsEl.querySelectorAll(".tm-tab"));

  /* ---------- Menu bar graphs ---------- */
  const statusEl = $("#statusItem");
  const STATUS = [["grok", grok.used, C.grok], ["claude", claude.five, C.claude], ["chatgpt", chatgpt.week, C.chatgpt], ["gemini", gemini.five, C.gemini]];
  statusEl.innerHTML = STATUS.map(([id, pct, c]) => `
    <button class="status__seg" type="button" data-id="${id}" aria-label="${TABS.find(([key]) => key === id)[1]} ${pct}% used">
      ${img(LOGO[id])}<span class="status__pct">${pct}%</span><span class="status__bar"><i style="--c:${c}" data-w="${pct}"></i></span>
    </button>`).join("");

  const fillBars = (root) => {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      root.querySelectorAll("[data-w]").forEach((el) => { el.style.width = `${el.dataset.w}%`; });
      root.querySelectorAll(".tm-seg i[data-w]").forEach((el) => {
        el.style.width = `calc((100% - ${(el.parentElement.children.length - 1) * 2}px) * ${el.dataset.w / 100})`;
      });
      root.querySelectorAll(".tm-stems").forEach((el) => el.classList.add("is-grown"));
    }));
  };

  let current = null;
  const select = (id) => {
    if (id === current) return;
    current = id;
    tabEls.forEach((t) => t.setAttribute("aria-selected", String(t.dataset.id === id)));
    content.innerHTML = PANELS[id]();
    panel.scrollTop = 0;
    content.classList.remove("is-entering");
    void content.offsetWidth;
    content.classList.add("is-entering");
    stage.style.setProperty("--accent", ACCENT[id]);
    fillBars(content);
  };

  const changeBudget = (button) => {
    const { view, page } = button.dataset;
    if (button.disabled || button.getAttribute("aria-pressed") === "true") return;
    if (view) budgetView = view;
    if (page) {
      const budgetId = button.closest("[data-budget]")?.dataset.budget || current;
      offsets.set(budgetId, Math.max(0, (offsets.get(budgetId) || 0) + Number(page)));
    }
    // Rebuild the panel so every Daily Budget card picks up the shared Usage|Forecast choice.
    const focused = button === document.activeElement;
    content.innerHTML = PANELS[current]();
    if (focused) {
      const target = view
        ? content.querySelector(`.tm-mode [data-view="${budgetView}"]`)
        : content.querySelector(".tm-nav button:enabled");
      target?.focus({ preventScroll: true });
    }
    fillBars(content);
  };
  content.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-view], button[data-page]");
    if (button) changeBudget(button);
  });

  /* ---------- Fit the 420pt panel into narrow screens ---------- */
  const fit = () => {
    const avail = desk.clientWidth - 22;
    panel.style.setProperty("--panel-scale", String(Math.min(1, avail / 420, (desk.clientHeight - 40) / 584)));
  };
  fit();
  window.addEventListener("resize", fit);

  /* ---------- Demo cursor walks through the tabs ---------- */
  const cursorEl = $("#fakeCursor");
  const tour = ["grok", "grokbot", "cursor", "claude", "forecast", "chatgpt", "usage", "gemini"];
  let step = 0;
  let timer = 0;
  let inView = true;
  let userActive = false;

  const pointAt = (el) => {
    const d = desk.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    cursorEl.style.setProperty("--cx", `${r.left - d.left + r.width * 0.55}px`);
    cursorEl.style.setProperty("--cy", `${r.top - d.top + r.height * 0.45}px`);
  };

  const advance = () => {
    clearTimeout(timer);
    if (!inView || userActive || document.hidden || reduceMotion) return;
    const id = tour[step % tour.length];
    step++;
    const tab = tabEls.find((t) => t.dataset.id === id) || $(`[data-view="${id}"]`, content);
    if (!tab || tab.disabled) return advance();
    pointAt(tab);
    timer = setTimeout(() => {
      cursorEl.classList.add("is-click");
      tab.classList.add("is-pressed");
      timer = setTimeout(() => {
        cursorEl.classList.remove("is-click");
        tab.classList.remove("is-pressed");
        if (tab.dataset.view) changeBudget(tab); else select(id);
        timer = setTimeout(advance, 3600);
      }, 140);
    }, 950);
  };

  tabEls.forEach((t) => t.addEventListener("click", () => select(t.dataset.id)));
  statusEl.querySelectorAll(".status__seg").forEach((b) => b.addEventListener("click", () => select(b.dataset.id)));

  const pause = () => {
    clearTimeout(timer);
    cursorEl.classList.remove("is-click");
    desk.querySelector(".is-pressed")?.classList.remove("is-pressed");
  };
  const resume = () => {
    pause();
    userActive = desk.matches(":hover, :focus-within");
    desk.classList.toggle("is-user", userActive);
    if (inView && !userActive && !document.hidden && !reduceMotion) timer = setTimeout(advance, 2000);
  };
  desk.addEventListener("pointerenter", resume);
  desk.addEventListener("pointerleave", resume);
  desk.addEventListener("focusin", resume);
  desk.addEventListener("focusout", () => queueMicrotask(resume));
  document.addEventListener("visibilitychange", resume);
  new IntersectionObserver(([e]) => {
    inView = e.isIntersecting;
    resume();
  }).observe(desk);

  // Settle the cursor near the panel before the first move.
  requestAnimationFrame(() => {
    const d = desk.getBoundingClientRect();
    cursorEl.style.setProperty("--cx", `${d.width * 0.45}px`);
    cursorEl.style.setProperty("--cy", `${d.height * 0.8}px`);
  });

  select("grok");
  fillBars(statusEl);
  step = 1;
})();
