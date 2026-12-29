// Home page: sample charts, the character and the visitor's own download button.
(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const text = (el, lead, rest) => el.replaceChildren(Object.assign(document.createElement("b"), { textContent: lead }), " " + rest);

  /* ---------- Download buttons: the visitor's OS first ---------- */
  const NAMES = { mac: "macOS", windows: "Windows", linux: "Linux" };
  const os = window.TokenMonOS.detectPlatform(navigator.userAgentData && navigator.userAgentData.platform, navigator.userAgent);
  if (os) {
    $("#navDownload").href = `support.html?download=${os}`;
    for (const group of $$("[data-downloads]")) {
      const links = $$("a", group);
      const order = window.TokenMonOS.orderForPlatform(links.map((a) => ({ platform: a.dataset.os })), os).map((l) => l.platform);
      // The first link in each group is the button; the others follow in order.
      links.forEach((a, i) => {
        a.dataset.os = order[i];
        a.href = `support.html?download=${order[i]}`;
        a.textContent = (a.classList.contains("btn") ? "Download for " : "") + NAMES[order[i]];
      });
    }
  }

  /* ---------- Hero: peekaboo ---------- */
  const ledge = $("#heroLedge"), peeker = $("#heroBot");
  const SPOTS = ["24%", "66%", "44%", "82%"];
  let seat = 0, ducking = false;
  const past = () => !calm.matches && ledge.getBoundingClientRect().bottom < 60;
  const settle = () => peeker.classList.toggle("is-away", ducking || past());
  peeker.addEventListener("click", () => {
    if (ducking) return;
    ducking = true;
    settle();
    setTimeout(() => {
      seat = (seat + 1) % SPOTS.length;
      ledge.style.setProperty("--spot", SPOTS[seat]);
      setTimeout(() => { ducking = false; settle(); }, 220);
    }, 380);
  });
  addEventListener("scroll", settle, { passive: true });

  /* ---------- Daily budget: the app's own rules (tokenmon-ui common.rs) ---------- */
  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const SPENT = [21, 19, 20], TODAY = 2, SHARE = 100 / 7;
  const used = SPENT.reduce((a, b) => a + b), rate = used / SPENT.length;
  // Usage: overspend pours into the days ahead, last day first.
  const eaten = DAYS.map(() => 0);
  for (let i = 6, left = used - SHARE * SPENT.length; i > TODAY; i--) {
    eaten[i] = Math.min(SHARE, left);
    left -= eaten[i];
  }
  // Forecast: does the week's allowance last through that day at the average use so far?
  const reach = (i) => used + rate * (i - TODAY);
  const MARK = {
    good: '<path d="M3 8.5 6.5 12 13 4.5"/>',
    risk: '<path d="M4 4l8 8M12 4l-8 8"/>',
  };
  const SPENT_TEXT = [
    "You used 21%. That’s 6.7% over the day’s share.",
    "You used 19%, another 4.7% over.",
    "Today: 20% used, so you’re 17.1% over for the week. Time to ease off.",
  ];
  let view = "forecast", day = TODAY;
  const tone = (i) => view === "forecast" ? (reach(i) <= 100 ? "good" : "risk")
    : eaten[i] > SHARE - 0.05 ? "risk" : eaten[i] > 0.05 ? "warning" : "good";
  const dayText = (i) => {
    if (i <= TODAY) return SPENT_TEXT[i];
    if (view === "forecast") return `${tone(i) === "good" ? "On track" : "At risk"}. At about ${rate}% a day, you’d reach ${reach(i)}% of the week’s allowance.`;
    if (tone(i) === "good") return "Still clear. The full 14.3% is yours.";
    if (tone(i) === "risk") return "All 14.3% is already used by earlier days.";
    return `${eaten[i].toFixed(1)}% is already used by earlier days, with ${(SHARE - eaten[i]).toFixed(1)}% left.`;
  };
  const dayButtons = DAYS.map((name, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "day";
    button.innerHTML = `<span class="day__tube"><i></i></span><span class="day__value"></span><span class="day__name">${name.slice(0, 3)}</span>`;
    const pick = () => { day = i; drawDays(); };
    button.addEventListener("click", pick);
    button.addEventListener("pointerenter", pick);
    return button;
  });
  function drawDays() {
    const forecast = view === "forecast";
    dayButtons.forEach((button, i) => {
      const ahead = i > TODAY;
      button.setAttribute("aria-pressed", String(i === day));
      button.setAttribute("aria-label", `${DAYS[i]}. ${dayText(i)}`);
      button.style.setProperty("--fill", ahead && !forecast ? `${eaten[i] / SHARE * 100}%` : "100%");
      button.style.setProperty("--c", ahead ? `color-mix(in srgb, var(--${tone(i)}) 27%, var(--well))` : "var(--claude)");
      button.style.setProperty("--tone", ahead ? `var(--${tone(i)})` : "var(--ink)");
      const value = $(".day__value", button);
      if (ahead && forecast) value.innerHTML = `<svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${MARK[tone(i)]}</svg>`;
      else value.textContent = `${Math.round(ahead ? eaten[i] : SPENT[i])}%`;
    });
    text($("#dayText"), DAYS[day], dayText(day));
    for (const button of $$("#budgetView button")) button.setAttribute("aria-pressed", String(button.dataset.view === view));
  }
  $("#days").replaceChildren(...dayButtons);
  for (const button of $$("#budgetView button")) button.addEventListener("click", () => { view = button.dataset.view; drawDays(); });
  drawDays();

  /* ---------- Usage today: he jumps to the hour you point at ---------- */
  // Tokens by hour, 6am to 10pm: Grok, Claude, OpenCode Go.
  const HOURS = [[0, 0, 0], [0, 0, 0], [1, 0, 0], [5, 2, 0], [7, 4, 1], [3, 3, 2], [2, 6, 0], [6, 5, 1], [9, 3, 0], [4, 7, 2], [2, 4, 1], [1, 2, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const SERIES = [["Grok", "var(--grok)"], ["Claude", "var(--claude)"], ["OpenCode Go", "var(--opencode)"]];
  const AXIS = { 0: "6am", 3: "9am", 6: "12pm", 9: "3pm", 12: "6pm", 16: "10pm" };
  const sums = HOURS.map((parts) => parts.reduce((a, b) => a + b));
  const most = Math.max(...sums), busiest = sums.indexOf(most);
  const tops = sums.map((n) => Math.max(3, n / most * 250));
  const clock = (i) => `${(i + 5) % 12 + 1}${i < 6 ? "am" : "pm"}`;
  const split = (i) => !sums[i] ? "No tokens used."
    : SERIES.map(([name], k) => [name, Math.round(HOURS[i][k] / sums[i] * 100)]).filter(([, share]) => share).map(([name, share]) => `${name} ${share}%`).join(", ")
      + (i === busiest ? ". The busiest hour of the day." : ".");

  const chart = $("#hours"), walker = $("#walker"), pose = walker.firstElementChild;
  // Until you point at an hour he waits on the ground beside the towers.
  const spot = (i) => i < 0 ? { x: 13.6 / HOURS.length, y: 0 } : { x: (i + 0.5) / HOURS.length, y: tops[i] - 1 };
  let hour = -1, here = spot(-1), frame = 0;
  const stand = ({ x, y }, how = "none") => {
    here = { x, y };
    walker.style.left = `${x * 100}%`;
    walker.style.bottom = `${y}px`;
    pose.style.transform = how;
  };
  function jump(to) {
    cancelAnimationFrame(frame);
    if (calm.matches) return stand(to);
    const width = chart.clientWidth, from = here;
    const path = window.TokenMonJump.arc(from, to, width, (walker.offsetWidth + $(".hour__tower", chart).offsetWidth) / 2, tops);
    // Even speed along the path.
    const run = [0];
    for (let j = 1; j < path.length; j++) run[j] = run[j - 1] + Math.hypot((path[j].x - path[j - 1].x) * width, path[j].y - path[j - 1].y);
    const length = run.at(-1), air = Math.min(900, 330 + length * 0.75), way = Math.sign(to.x - from.x), start = performance.now();
    let j = 0;
    const step = (now) => {
      const t = Math.max(0, (now - start) / air);
      if (t < 1) {
        const gone = length * (t + t * t * (3 - 2 * t)) / 2;
        while (j < path.length - 2 && run[j + 1] < gone) j++;
        const k = Math.min(1, (gone - run[j]) / (run[j + 1] - run[j] || 1)), a = path[j], b = path[j + 1];
        const stretch = Math.min(1, 6 * t, 6 * (1 - t));
        stand({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }, `rotate(${6 * way * Math.sin(2 * Math.PI * t)}deg) scale(${1 - 0.14 * stretch}, ${1 + 0.08 * stretch})`);
      } else {
        // A small squash as he lands.
        const landed = Math.min(1, (t - 1) * air / 200), squash = Math.sin(Math.PI * landed) * 0.12;
        stand(to, landed < 1 ? `scale(${1 + squash}, ${1 - squash})` : "none");
        if (landed === 1) return;
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }
  const point = (i) => {
    if (i === hour) return;
    hour = i;
    if (i < 0) text($("#hourText"), `Busiest at ${clock(busiest)}.`, "Point at an hour to see how it splits.");
    else text($("#hourText"), clock(i), split(i));
    jump(spot(i));
  };
  $("#hourBars").replaceChildren(...HOURS.map((parts, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "hour";
    button.setAttribute("aria-label", `${clock(i)}. ${split(i)}`);
    button.innerHTML = `<span class="hour__tower" style="--h:${tops[i]}px">${sums[i] ? parts.map((n, k) => `<i style="flex:${n};--c:${SERIES[k][1]}"></i>`).join("") : ""}</span>`;
    button.addEventListener("click", () => point(i));
    button.addEventListener("focus", () => point(i));
    button.addEventListener("pointerenter", () => point(i));
    return button;
  }));
  $("#hourAxis").replaceChildren(...HOURS.map((_, i) => Object.assign(document.createElement("span"), { textContent: AXIS[i] || "" })));
  chart.addEventListener("pointerleave", () => point(-1));
  stand(here);

  /* ---------- Which plan has room ---------- */
  const PLANS = [["ChatGPT (Codex)", 45], ["Claude", 40], ["Grok", 34]];
  const rooms = $$("#rooms > div");
  let room = PLANS.map(([, left]) => left);
  const drawRooms = () => rooms.forEach((row, i) => {
    $("b", row).textContent = `${room[i]}% left`;
    $("i", row).style.setProperty("--w", `${room[i]}%`);
  });
  $("#giveTask").addEventListener("click", () => {
    if (Math.max(...room) < 12) room = PLANS.map(([, left]) => left);
    const best = room.indexOf(Math.max(...room));
    room[best] -= 7;
    drawRooms();
    $("#helperText").textContent = `Sent to ${PLANS[best][0]}. It had the most left.`;
    const helper = $("#helper");
    helper.classList.remove("is-hopping");
    void helper.offsetWidth;
    helper.classList.add("is-hopping");
  });

  /* ---------- Privacy: he sleeps until you come near ---------- */
  const sleeper = $("#sleeper");
  for (const type of ["pointerenter", "focus", "click"]) sleeper.addEventListener(type, () => sleeper.classList.add("is-awake"));
  for (const type of ["pointerleave", "blur"]) sleeper.addEventListener(type, () => sleeper.classList.remove("is-awake"));

  /* ---------- Take him home: he rises to meet you ---------- */
  const greeter = $("#greeter");
  $("#installCard").addEventListener("pointerenter", () => greeter.classList.add("is-up"));
  $("#installCard").addEventListener("pointerleave", () => greeter.classList.remove("is-up"));
  greeter.addEventListener("click", () => greeter.classList.toggle("is-up"));
})();
