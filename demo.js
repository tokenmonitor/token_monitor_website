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
  const controls = `<a class="tm-heart" href="support.html" aria-label="Support TokenMon" title="Donate"><span class="heart-icon" aria-hidden="true"></span></a>${icon("gear")}${icon("power")}`;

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
  const mondayOfWeek = (d) => addDays(d, -((d.getDay() + 6) % 7));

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

  // A single view preference follows the user across provider tabs.
  let fullWeek = false;
  const offsets = new Map();
  const weekly = 100 / 7;
  const earlierDays = [8, 3, 2, 8, 15, 19, 8, 9, 11, 6, 10, 4, 8, 5];
  const budgetCard = (id, values, used, elapsedDays = values.length, daily = weekly) => {
    const offset = offsets.get(id) || 0;
    const start = (fullWeek ? 1 - values.length : -6) - 7 * offset;
    const first = addDays(today, start);
    const headroom = daily * elapsedDays - used;
    const period = daily === weekly ? "week" : "month";
    const pace = headroom < 0 ? `Over by ${(-headroom).toFixed(1)}%: ease off to last all ${period}`
      : headroom < 0.05 ? "On pace: nothing extra to use today"
      : `Use up to ${headroom.toFixed(1)}% more today to last all ${period}`;
    const fraction = values.at(-1) / daily;
    const tone = headroom <= 0 || fraction >= 1 ? "risk" : fraction >= 0.8 ? "warning" : "good";
    const stems = Array.from({length: 7}, (_, i) => {
      const ahead = start + i;
      const day = addDays(today, ahead);
      const index = values.length - 1 + ahead;
      const value = index < 0 ? earlierDays.at(index) : values[index];
      const prior = !offset && index < 0 && daily === weekly;
      const future = ahead > 0;
      const covered = used + used / elapsedDays * ahead <= 100;
      const forecast = covered ? "On track" : "At risk";
      const label = future ? (covered ? "✓" : "×") : Math.round(value) + "%";
      const hint = future ? `${forecast} · ≈${(used / elapsedDays).toFixed(1)}% / 24h` : `${value}% used`;
      const fill = value ? Math.min(68, Math.max(6, 68 * value / daily)) : 0;
      return `<div class="tm-stem${future ? " is-future " + (covered ? "good" : "risk") : ""}" title="${day.toDateString()} · ${hint}">
        <div class="tm-stem__track">${value ? `<i style="--c:${C[id]};--h:${fill}px;--i:${i * 45}ms;opacity:${prior ? 0.45 : 1}"></i>` : ""}</div>
        <div class="tm-stem__labels"><span aria-label="${hint}">${label}</span><span>${WD[day.getDay()].slice(0, 2)}</span></div>
      </div>`;
    }).join("");
    return card(`
      <div class="tm-section-row">${section("Daily Budget")}<span class="tm-digit">${daily.toFixed(1)}%</span><span class="tm-spacer"></span>
        <div class="tm-mode" role="group" aria-label="Budget view">
          <button data-view="rolling" aria-pressed="${!fullWeek}">Last 7 days</button>
          <button data-view="full" aria-pressed="${fullWeek}">Full week</button>
        </div>
      </div>
      <div class="tm-nav">
        <button data-page="1" aria-label="Previous week" ${offset === 1 ? "disabled" : ""}>${icon("chevron-left")}</button>
        <b class="tm-digit">${rangeLabel(first, addDays(first, 6))}</b>
        <button data-page="-1" aria-label="Next week" ${offset ? "" : "disabled"}>${icon("chevron-right")}</button>
      </div>
      <div class="tm-stems">${stems}</div>
      ${offset ? "" : `<div class="tm-pace ${tone}">${pace}</div>`}`);
  };

  /* ---------- Sample snapshots ---------- */
  const M = 100 / 30;

  const claudeReset = at(addDays(today, 2), 10);
  const claude = { five: 18, week: 42, values: [9, 11, 6, 10, 6] };

  const grokReset = at(addDays(today, 3), 16);
  const grok = { used: 71, products: [["Chat", 38, P.chat], ["Build", 21, P.build], ["API", 8, P.api], ["Imagine", 4, P.imagine]], values: [17, 22, 14, 18] };

  const cursorStart = addDays(today, -18);
  const cursorReset = at(addDays(today, 12), 9);
  const weekStart = mondayOfWeek(today);
  const cursorWeek = [3.1, 4.6, 2.2, 3.8, 5.1, 1.4, 2.9];
  const cursor = { pools: [["Total", 57], ["Auto + Composer", 41], ["API (Other Models)", 16]] };

  const ocStart = addDays(today, -10);
  const ocWeek = [2.4, 1.1, 3.6, 2.8, 1.9, 0.8, 2.2];
  const opencode = { five: 12, week: 38, month: 22 };

  const grokbotReset = at(addDays(today, 6), 18);
  const grokbot = { used: 21, values: [12, 9] };

  const chatgpt = { week: 23, values: [11, 12], reset: at(addDays(today, 6), 6, 25) };
  const openrouter = { used: 24 };

  const elapsed = (start) => Math.round((today - start) / DAY) + 1;
  const weekValuesThroughToday = (week) => week.slice(0, Math.round((today - weekStart) / DAY) + 1);

  /* ---------- Panels ---------- */
  const PANELS = {
    overview: () => {
      const ovCard = (p, name, meta, pct, color, reset) => card(`
        <div class="tm-hrow"><span class="tm-hlabel">${img(LOGO[p])}<span class="tm-title">${name}</span></span><span class="tm-meta tm-meta--upper">— ${meta}</span><span class="tm-spacer"></span><span class="tm-digit">${pct}% Used</span></div>
        ${bar(pct, color)}
        <div class="tm-reset">${reset ? resetCaption(reset) : "$57.00 left"}</div>
        ${p === "gemini" ? "" : signOut()}`);
      return `
        <div class="tm-hrow">
          <span class="tm-hlabel">${img(LOGO.tokenmon, "tm-mark")}<span class="tm-title">TokenMon</span></span>
          <span class="tm-spacer"></span><span class="tm-version">v1.16.4</span>${controls}
        </div>
        ${ovCard("grok", "Grok", "Weekly", grok.used, C.grok, grokReset)}
        ${ovCard("cursor", "Cursor", "Monthly", 57, C.cursor, cursorReset)}
        ${ovCard("opencode", "OpenCode", "Monthly", opencode.month, C.opencode, at(addDays(today, 20), 0))}
        ${ovCard("claude", "Claude", "Weekly", claude.week, C.claude, claudeReset)}
        ${ovCard("chatgpt", "ChatGPT", "Weekly", chatgpt.week, C.chatgpt, chatgpt.reset)}
        ${ovCard("openrouter", "OpenRouter", "Credits", openrouter.used, C.openrouter, null)}
        ${ovCard("grokbot", "Grokbot", "Weekly", grokbot.used, C.grokbot, grokbotReset)}
        ${ovCard("gemini", "Gemini", "Weekly", 12, C.gemini, at(addDays(today, 4), 10))}`;
    },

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
      ${budgetCard("grok", grok.values, grok.used)}
      ${signOut()}`,

    cursor: () => `
      ${header("cursor", "Cursor", "Cursor Pro")}
      ${card(`${section("Usage Pool Monthly")}${cursor.pools.map(([l, v]) => track(l, v, C.cursor, resetCaption(cursorReset))).join("")}`)}
      ${budgetCard("cursor", weekValuesThroughToday(cursorWeek), 57, elapsed(cursorStart), M)}
      ${signOut()}`,

    opencode: () => `
      ${header("opencode", "OpenCode Go")}
      ${card(`${section("Usage Pool Mixed")}
        ${track("5-Hour", opencode.five, C.opencode, resetCaption(nextHour(3)))}
        ${track("Weekly", opencode.week, C.opencode, resetCaption(at(addDays(today, 4), 0)))}
        ${track("Monthly", opencode.month, C.opencode, resetCaption(at(addDays(today, 20), 0)))}`)}
      ${budgetCard("opencode", weekValuesThroughToday(ocWeek), opencode.month, elapsed(ocStart), M)}
`,

    claude: () => `
      ${header("claude", "Claude")}
      ${card(`${section("Usage Pool Mixed")}
        ${track("5-Hour Window", claude.five, C.claude, resetCaption(nextHour(2)))}
        ${track("Weekly", claude.week, C.claude, resetCaption(claudeReset))}`)}
      ${budgetCard("claude", claude.values, claude.week)}
      ${signOut(2)}`,

    chatgpt: () => `
      ${header("chatgpt", "ChatGPT", "Prolite")}
      ${card(`${section("Usage Pool Weekly")}
        ${track("Weekly", chatgpt.week, C.chatgpt, resetCaption(chatgpt.reset))}`)}
      ${budgetCard("chatgpt", chatgpt.values, chatgpt.week)}
      ${signOut(1)}`,

    gemini: () => `
      ${header("gemini", "Gemini")}
      ${card(`${section("Gemini Models")}
        ${track("5-Hour Window", 0, C.gemini, resetCaption(nextHour(3)))}
        ${track("Weekly", 12, C.gemini, resetCaption(at(addDays(today, 4), 10)))}`)}
      ${card(`${section("Claude and GPT Models")}
        ${track("5-Hour Window", 8, C.gemini, resetCaption(nextHour(2)))}
        ${track("Weekly", 29, C.gemini, resetCaption(at(addDays(today, 3), 9)))}`)}`,

    openrouter: () => `
      ${header("openrouter", "OpenRouter", "Account credits")}
      ${card(`${sectionRow("Credit Budget", `${openrouter.used}% Used`)}
        ${track("Credits used", openrouter.used, C.openrouter, "$18.00 of $75.00 · $57.00 left", false)}`)}
      ${budgetCard("openrouter", [5, 7, 4, 8], openrouter.used)}
      ${signOut()}`,

    grokbot: () => `
      ${header("grokbot", "Grokbot")}
      ${card(`${sectionRow("Usage Pool Weekly", `${grokbot.used}% Used`)}
        <div class="tm-caption">via Cursor</div>
        ${track("Weekly", grokbot.used, C.grokbot, resetCaption(grokbotReset), false)}`)}
      ${budgetCard("grokbot", grokbot.values, grokbot.used)}
      ${signOut()}`,
  };

  /* ---------- Switcher (4 per row, padded with empty cells) ---------- */
  const TABS = [
    ["overview", "All"], ["grok", "Grok"], ["cursor", "Cursor"], ["opencode", "OpenCode"],
    ["claude", "Claude"], ["chatgpt", "ChatGPT"], ["openrouter", "OpenRouter"], ["grokbot", "Grokbot"], ["gemini", "Gemini"],
  ];
  const tabsEl = $("#tmTabs");
  const content = $("#tmContent");
  const desk = $("#desk");
  const panel = $("#tmPanel");
  const stage = desk.closest(".stage");
  const ACCENT = { gemini: C.gemini, overview: "var(--claude)", grok: "var(--grok)", cursor: "var(--cursor)", opencode: "var(--opencode)", claude: "var(--claude)", chatgpt: "var(--chatgpt)", openrouter: "var(--openrouter)", grokbot: "var(--grokbot)" };

  const rows = [];
  for (let i = 0; i < TABS.length; i += 4) rows.push(TABS.slice(i, i + 4));
  tabsEl.innerHTML = rows.map((row) => `<div class="tm-switcher__row">${row.map(([id, label]) => `
    <button class="tm-tab" type="button" role="tab" aria-selected="false" data-id="${id}">
      ${id === "overview" ? "" : img(LOGO[id])}<span>${label}</span>
    </button>`).join("")}</div>`).join("");
  const tabEls = Array.from(tabsEl.querySelectorAll(".tm-tab"));

  /* ---------- Menu bar graphs ---------- */
  const statusEl = $("#statusItem");
  const STATUS = [["grok", grok.used, C.grok], ["claude", claude.five, C.claude], ["chatgpt", chatgpt.week, C.chatgpt], ["gemini", 0, C.gemini]];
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

  const changeBudget = button => {
    const {view, page} = button.dataset;
    if (button.disabled || button.getAttribute("aria-pressed") === "true") return;
    if (view) fullWeek = view === "full";
    if (page) offsets.set(current, (offsets.get(current) || 0) + Number(page));
    // Replace only the budget card so the usage tracks do not replay.
    const next = document.createElement("template");
    next.innerHTML = PANELS[current]();
    const card = button.closest(".tm-card");
    const replacement = next.content.querySelector(".tm-mode").closest(".tm-card");
    const focused = button === document.activeElement;
    card.replaceWith(replacement);
    if (focused) replacement.querySelector(view ? '[aria-pressed="true"]' : ".tm-nav button:enabled").focus({preventScroll: true});
    fillBars(replacement);
  };
  content.addEventListener("click", event => {
    const button = event.target.closest("[data-view], [data-page]");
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
  const tour = ["chatgpt", "full", "grok", "claude", "rolling", "gemini", "overview", "cursor", "opencode", "grokbot", "openrouter"];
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

  select("chatgpt");
  fillBars(statusEl);
  step = 1;
})();
