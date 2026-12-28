// Live preview of the TokenMon menu bar dropdown.
//
// Each panel follows the layout of its view in the app (switcher, cards, usage
// tracks, daily budget bars, stat grid, All tab).
// Usage figures are sample values; dates are computed from today.
(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DAY = 86400000;

  /* ---------- Colours (ProviderAccent at 0.85, as ProviderColors uses) ---------- */
  const C = {
    grok: "rgb(28 97 209 / 0.85)",
    opencode: "rgb(255 140 0 / 0.85)",
    claude: "rgb(217 120 87 / 0.85)",
    chatgpt: "rgb(41 133 117 / 0.85)",
    grokbot: "rgb(97 107 128 / 0.85)",
    gemini: "rgb(66 133 245 / 0.85)",
  };
  // OpenCode weekly and monthly bars (ModelPalette.purple).
  const PURPLE = "rgb(148 112 219)";
  // The shared pool's three parts (All tab bar and combined Grok tab).
  const POOL = { grok: "rgb(28 97 209)", bot: "rgb(102 140 209)", build: "rgb(140 199 255)" };
  // Grok product palette (ProductColor).
  const P = {
    chat: "rgb(28 97 209)",
    imagine: "rgb(191 230 255)",
  };

  const LOGO = {
    gemini: "assets/logos/gemini.svg",
    grok: "assets/logos/grok.svg",
    opencode: "assets/logos/opencode.svg",
    claude: "assets/logos/claude.svg",
    chatgpt: "assets/logos/chatgpt.svg",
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
        spent = (earlierDays[i] ?? 0) * daily / weekly;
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

  /* ---------- Sample snapshots (made-up figures, relative to today) ---------- */
  // One account on The X Subscription: Grok, Grok Bot and Grok Build draw on
  // one weekly pool, so the Grok and Grok Bot tabs show the same total and daily bars.
  const pool = {
    used: 66,
    values: [19, 21, 14, 12],
    first: addDays(today, -3),
    reset: at(addDays(today, 3), 16),
  };
  const shares = [
    { name: "Grok", pct: 14, color: POOL.grok, items: [["Chat", "10%", P.chat], ["Imagine", "4%", P.imagine]] },
    { name: "Grok Bot", pct: 33, color: POOL.bot, items: [["You", "17%", "rgb(77 89 115)"], ["Routines", "11%", "rgb(102 143 209)"], ["Bot to Bot", "5%", "rgb(107 173 179)"]] },
    { name: "Grok Build", pct: 19, color: POOL.build, items: [["", "9.4M tokens", POOL.build], ["", "$7.20 this month", POOL.build]] },
  ];
  const grokStats = [["Monthly spend", "$38.60"], ["Total tokens", "52M"], ["Input tokens", "1.8M"], ["Output tokens", "610K"]];

  const claudeReset = at(addDays(today, 4), 1);
  const claude = {
    five: 30, week: 60, values: [21, 19, 20], first: addDays(today, -2),
    stats: [["Tokens this month", "148M"], ["Spend this month", "$96.40"], ["Total tokens", "2.0B"], ["Total spend", "$1,234.00"]],
    models: [["Opus 5.6", 61.2], ["Sonnet 5.6", 29.1], ["Haiku 5.5", 6.1]],
    split: [["Opus", 38, "rgb(217 120 87)"], ["Sonnet", 18, "rgb(234 181 163)"], ["Haiku", 4, "rgb(141 78 57)"]],
  };

  const chatgpt = { week: 55, values: [18, 22, 15], first: addDays(today, -2), reset: at(addDays(today, 5), 6, 25) };

  const gemini = [
    { id: "gemini", name: "Gemini Models", five: 0, week: 22, values: [9, 8, 5], first: addDays(today, -2), reset: at(addDays(today, 4), 10), models: "Gemini 4 Argon, Gemini 4 Carbon" },
    { id: "gemini-shared", name: "Claude and GPT models", five: 10, week: 61, values: [24, 21, 16], first: addDays(today, -2), reset: at(addDays(today, 4), 10), models: "Claude Opus 5.6, Claude Sonnet 5.6" },
  ];

  // OpenCode Go limits: $12 per 5 hours, $30 per week, $60 per month.
  const opencode = {
    five: 15, week: 24, month: 12, values: [4, 3, 2, 3], first: addDays(today, -3),
    weekReset: at(addDays(today, 3), 9), monthReset: at(addDays(today, 27), 9),
    stats: [["Monthly spend", "$7.20"], ["Total tokens", "21M"], ["Input tokens", "1.1M"], ["Output tokens", "240K"]],
    models: [["GLM-5.1", 3.9], ["Kimi K2.5", 2.2], ["MiniMax M2.5", 1.1]],
  };

  // Tokens by hour, 6am to 10pm: [Grok, Claude, OpenCode Go].
  const HOURS = [[0, 0, 0], [0, 0, 0], [1, 0, 0], [5, 2, 0], [7, 4, 1], [3, 3, 2], [2, 6, 0], [6, 5, 1], [9, 3, 0], [4, 7, 2], [2, 4, 1], [1, 2, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const HOUR_SERIES = [["Grok", C.grok], ["Claude", C.claude], ["Go", C.opencode]];

  /* ---------- Panel parts ---------- */
  const poolCard = (color) => card(`
    ${sectionRow("Usage Pool Weekly", `${pool.used}% Used`)}
    ${bar(pool.used, color)}
    <div class="tm-reset">${resetCaption(pool.reset)}</div>`);
  const poolBudget = (id, accent) => budgetCard({ id, first: pool.first, values: pool.values, used: pool.used, accent });
  const dot = (color) => `<i style="--c:${color}"></i>`;
  const seg = (parts, total) => `<div class="tm-seg">${parts.map(([, v, c]) => `<i style="--c:${c}" data-w="${v * 100 / total}"></i>`).join("")}${parts.reduce((a, [, v]) => a + v, 0) < total ? `<i class="is-rest"></i>` : ""}</div>`;
  const chips = (parts, mark = "") => `<div class="tm-cats tm-cats--spread">${parts.map(([n, v, c]) => `<span class="tm-cat tm-body">${dot(c)}<b>${n}</b><span class="tm-digit">${mark}${v}%</span></span>`).join("")}</div>`;
  const breakdown = (parts) => card(`
    ${section("Usage Breakdown")}
    ${seg(parts, parts.reduce((a, [, v]) => a + v, 0))}
    ${chips(parts)}`);
  const groupedBreakdown = () => card(`
    ${section("Usage Breakdown")}
    ${seg(shares.map((s) => [s.name, s.pct, s.color]), pool.used)}
    ${shares.map((s) => `<div class="tm-group">
      <div class="tm-group__head tm-body">${dot(s.color)}<b>${s.name}</b><span class="tm-spacer"></span><span class="tm-digit">${s.pct}%</span></div>
      <div class="tm-group__items">${s.items.map(([n, v, c]) => `<span class="tm-cat">${dot(c)}${n ? `${n} ${v}` : v}</span>`).join("")}</div>
    </div>`).join("")}`);
  const modelRows = (models, most, color, logo) => models.map(([name, usd]) => `<div class="tm-track">
      <div class="tm-track__row"><span class="tm-hlabel">${logo ? img(logo) : ""}<span class="tm-digit">${name}</span></span><span class="tm-digit">$${usd.toFixed(2)}</span></div>
      ${bar(usd * 100 / most, color)}
    </div>`).join("");
  const statGrid = (stats, note = "") => `<div class="tm-card tm-stats">
    ${stats.map(([l, v]) => `<div class="tm-stat">${section(l)}<b class="tm-digit">${v}</b></div>`).join("")}
    ${note ? `<div class="tm-stats__note tm-reset">${note}</div>` : ""}
  </div>`;
  const inLabel = (d) => {
    const minutes = Math.max(0, Math.round((d - new Date()) / 60000));
    const days = Math.floor(minutes / 1440);
    return days ? `in ${days}d ${Math.floor(minutes / 60) % 24}h` : `in ${Math.floor(minutes / 60)}h ${minutes % 60}m`;
  };
  const overviewCard = (provider, title, window, pct, body, signsOut = true) => card(`
    <div class="tm-hrow">
      <span class="tm-hlabel">${img(LOGO[provider])}<span class="tm-title">${title}</span></span>
      <span class="tm-section">— ${window}</span>
      <span class="tm-spacer"></span>
      ${pct === null ? "" : `<span class="tm-digit">${pct}% Used</span>`}
    </div>
    ${body}
    ${signsOut ? signOut() : ""}`);
  const usageToday = () => {
    const max = Math.max(...HOURS.map((parts) => parts.reduce((a, b) => a + b)));
    const axis = { 0: "6", 3: "9", 6: "12", 9: "3", 12: "6", 16: "10" };
    return card(`
      ${section("Usage Today")}
      <div class="tm-hours">${HOURS.map((parts, i) => {
        const total = parts.reduce((a, b) => a + b);
        return `<div class="tm-hours__col">
        <div class="tm-hours__stem">${total ? `<div style="height:${(total * 100 / max).toFixed(1)}%">${parts.map((v, k) => `<i style="--c:${HOUR_SERIES[k][1]};flex:${v}"></i>`).join("")}</div>` : "<span></span>"}</div>
        <small>${axis[i] ?? ""}</small>
      </div>`;
      }).join("")}</div>
      <div class="tm-cats">${HOUR_SERIES.map(([name, c]) => `<span class="tm-cat tm-caption">${dot(c)}${name}</span>`).join("")}</div>`);
  };
  const topProviders = () => card(`
    ${sectionRow("Top Providers This Month", "by spend")}
    ${[["claude", "Claude", "~$96.40", 100, C.claude], ["grok", "Grok", "$38.60", 40, C.grok], ["opencode", "OpenCode", "~$7.20", 7, C.opencode]].map(([id, name, usd, w, c]) => `<div class="tm-track">
      <div class="tm-track__row"><span class="tm-hlabel">${img(LOGO[id])}<span class="tm-digit">${name}</span></span><span class="tm-digit">${usd}</span></div>
      ${bar(w, c)}
    </div>`).join("")}`);
  const nextResets = () => card(`
    ${section("Next Resets")}
    ${[["claude", "Claude", "5-Hour Window", nextHour(3)], ["grok", "Grok", "Weekly", pool.reset], ["claude", "Claude", "Weekly", claudeReset], ["chatgpt", "ChatGPT", "Weekly", chatgpt.reset], ["opencode", "OpenCode", "Weekly", opencode.weekReset]]
      .sort((a, b) => a[3] - b[3])
      .map(([id, name, win, when]) => `<div class="tm-hrow"><span class="tm-hlabel">${img(LOGO[id])}<span class="tm-digit">${name}</span></span><span class="tm-caption">${win}</span><span class="tm-spacer"></span><span class="tm-digit">${inLabel(when)}</span></div>`).join("")}`);

  /* ---------- Panels ---------- */
  const PANELS = {
    all: () => `
      ${header("tokenmon", "TokenMon", "v1.17.0")}
      ${overviewCard("claude", "Claude", "Weekly", claude.week, `
        ${seg(claude.split, 100)}
        ${chips(claude.split, "~")}
        <div class="tm-reset">${resetCaption(claudeReset)}</div>`)}
      ${overviewCard("chatgpt", "ChatGPT", "Codex", chatgpt.week, `
        ${bar(chatgpt.week, C.chatgpt)}
        <div class="tm-reset">${resetCaption(chatgpt.reset)}</div>`)}
      ${overviewCard("grok", "Grok", "Weekly", pool.used, `
        ${seg(shares.map((s) => [s.name, s.pct, s.color]), 100)}
        ${chips(shares.map((s) => [s.name, s.pct, s.color]))}
        <div class="tm-reset">${resetCaption(pool.reset)}</div>`)}
      ${overviewCard("gemini", "Gemini", "Weekly", null, gemini.map((g) => `${track(g.name, g.week, C.gemini, resetCaption(g.reset))}`).join(""), false)}
      ${overviewCard("opencode", "OpenCode", "Monthly", opencode.month, `
        ${bar(opencode.month, PURPLE)}
        <div class="tm-reset">${resetCaption(opencode.monthReset)}</div>`)}
      ${usageToday()}
      ${topProviders()}
      ${nextResets()}`,

    claude: () => `
      ${header("claude", "Claude")}
      ${card(`${section("Usage Pool Mixed")}
        ${track("5-Hour Window", claude.five, C.claude, resetCaption(nextHour(3)))}
        ${track("Weekly", claude.week, C.claude, resetCaption(claudeReset))}`)}
      ${budgetCard({ id: "claude", first: claude.first, values: claude.values, used: claude.week, accent: C.claude })}
      ${statGrid(claude.stats, "This PC")}
      ${card(`${sectionRow("Models This Month", "")}
        ${modelRows(claude.models, claude.models[0][1], C.claude, LOGO.claude)}`)}
      ${signOut(2)}`,

    chatgpt: () => `
      ${header("chatgpt", "ChatGPT", "Prolite")}
      ${card(`${section("Usage Pool Weekly")}
        ${track("Weekly", chatgpt.week, C.chatgpt, resetCaption(chatgpt.reset))}`)}
      ${budgetCard({ id: "chatgpt", first: chatgpt.first, values: chatgpt.values, used: chatgpt.week, accent: C.chatgpt })}
      ${signOut(1)}`,

    grok: () => `
      ${header("grok", "Grok")}
      ${poolCard(C.grok)}
      ${groupedBreakdown()}
      ${poolBudget("grok", C.grok)}
      ${statGrid(grokStats)}
      ${signOut()}`,

    grokbot: () => `
      ${header("grokbot", "Grok Bot")}
      ${poolCard(C.grokbot)}
      ${breakdown(shares[1].items.map(([n, v, c]) => [n, parseInt(v, 10), c]))}
      ${poolBudget("grokbot", C.grokbot)}
      ${signOut()}`,

    gemini: () => `
      ${header("gemini", "Gemini")}
      ${gemini.map((g) => `${card(`${section(g.name)}
        ${track("5-Hour Window", g.five, C.gemini, resetCaption(nextHour(3)))}
        ${track("Weekly", g.week, C.gemini, resetCaption(g.reset))}
        <div class="tm-caption">Models in this group: ${g.models}</div>`)}
      ${budgetCard({ id: g.id, first: g.first, values: g.values, used: g.week, accent: C.gemini, groupLabel: g.name })}`).join("")}`,

    opencode: () => `
      ${header("opencode", "OpenCode Go")}
      ${card(`${section("Usage Pool Mixed")}
        ${track("5-Hour", opencode.five, C.opencode, "Resets in 3 hours")}
        ${track("Weekly", opencode.week, PURPLE, resetCaption(opencode.weekReset))}
        ${track("Monthly", opencode.month, PURPLE, resetCaption(opencode.monthReset))}`)}
      ${budgetCard({ id: "opencode", first: opencode.first, values: opencode.values, used: opencode.month, daily: 100 / 30, laterDays: 23, accent: C.opencode })}
      ${card(`${section("Top Models by Spend")}
        ${modelRows(opencode.models, 7.2, C.opencode)}`)}
      ${statGrid(opencode.stats, "This PC")}
      ${signOut()}`,
  };

  /* ---------- Switcher: four to a row, All first ---------- */
  const TABS = [
    ["all", "All"], ["claude", "Claude"], ["chatgpt", "ChatGPT"], ["grok", "Grok"],
    ["grokbot", "Grok Bot"], ["gemini", "Gemini"], ["opencode", "OpenCode"],
  ];
  const tabsEl = $("#tmTabs");
  const content = $("#tmContent");
  const desk = $("#desk");
  const panel = $("#tmPanel");
  const stage = desk.closest(".stage");
  const ACCENT = { all: "var(--grok)", gemini: C.gemini, grok: "var(--grok)", claude: "var(--claude)", chatgpt: "var(--chatgpt)", opencode: "var(--opencode)", grokbot: "var(--grokbot)" };

  const rows = [];
  for (let i = 0; i < TABS.length; i += 4) rows.push(TABS.slice(i, i + 4));
  tabsEl.innerHTML = rows.map((row) => `<div class="tm-switcher__row">${row.map(([id, label]) => `
    <button class="tm-tab" type="button" role="tab" aria-selected="false" data-id="${id}">
      ${id === "all" ? "" : img(LOGO[id])}<span>${label}</span>
    </button>`).join("")}</div>`).join("");
  const tabEls = Array.from(tabsEl.querySelectorAll(".tm-tab"));

  /* ---------- Menu bar graphs ---------- */
  const statusEl = $("#statusItem");
  const STATUS = [["claude", claude.five, C.claude], ["chatgpt", chatgpt.week, C.chatgpt], ["grok", pool.used, C.grok], ["gemini", gemini[0].five, C.gemini]];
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
  const tour = ["claude", "forecast", "chatgpt", "usage", "grok", "grokbot", "gemini", "opencode", "all"];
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

  select("claude");
  fillBars(statusEl);
  step = 1;
})();
