"use strict";
const metrics = {tokens: "Total tokens", peak: "Busiest day", days: "Active days"};
const limit = 10;
const get = id => document.getElementById(id);
const format = new Intl.NumberFormat("en", {notation:"compact", maximumFractionDigits:1});
const percent = row => row.participants > 1 ? Math.round(100 * row.below / (row.participants - 1)) : null;
const ordinal = n => n === null ? "—" : n + (n >= 11 && n <= 13 ? "th" : ["th","st","nd","rd"][n % 10] || "th");
const compact = row => row.metric === "days" ? String(row.value) : format.format(Number(row.value));
const short = id => id.slice(0, 6) + "…" + id.slice(-4);
const label = row => row.nickname || short(row.id);
const node = (tag, text, cls) => {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (cls) el.className = cls;
  return el;
};

const SVG = "http://www.w3.org/2000/svg";
const svg = (tag, attrs) => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
  return el;
};

// A mirrored 5 by 5 pattern drawn from the public ID.
function avatar(id) {
  const el = svg("svg", {class: "identicon", viewBox: "-1.2 -1.2 7.4 7.4", "aria-hidden": "true"});
  el.style.setProperty("--hue", parseInt(id.slice(-4),16) % 360);
  let d = "";
  for (let y=0; y<5; y++) [0,1,2,1,0].forEach((x, k) => { if (parseInt(id[y * 3 + x],16) % 2) d += "M"+k+" "+y+"h1v1h-1z"; });
  el.append(svg("path", {d}));
  return el;
}

// Local preview only. The live API ranks the entire cohort in SQLite.
function examples(span = 7) {
  const names = ["fern", "", "orbit", "olive", "", "northstar", "", "cedar", "dusk", "", "atlas", "river"];
  const users = Array.from({length: 32}, (_,i) => {
    const id = ((BigInt(i+1)*0x9e3779b97f4a7c15n) & 0xffffffffffffffffn).toString(16).padStart(16,"0");
    const days = Math.max(1, Math.round((7 - (i*5 % 6)) * span / 7));
    const tokens = Math.round(3100000000 * span / 7 / (i+1) ** 1.25);
    const peak = Math.ceil(tokens / days + (tokens - tokens / days) * ((i*13)%17)/32);
    return {id, nickname:names[i%names.length] && (names[i%names.length]+(i>=12 ? i : "")), tokens, peak, days};
  });
  return Object.keys(metrics).flatMap(metric => [...users].sort((a,b)=>b[metric]-a[metric]).map(u => ({
    id:u.id, nickname:u.nickname, metric, value:String(u[metric]), participants:users.length,
    place:1+users.filter(v=>v[metric]>u[metric]).length, below:users.filter(v=>v[metric]<u[metric]).length
  })));
}

let data = [], me = "", sample = false, page = 0, metric = "tokens";
const mine = key => data.find(row => row.metric === key && row.id === me);
function table() {
  const rows = data.filter(row=>row.metric===metric);
  const visible = rows.slice(page*limit,(page+1)*limit);
  get("unit").textContent = metric==="days" ? "Days" : "Tokens";
  get("rows").replaceChildren();
  for (const row of visible) {
    const tr = node("tr");
    const cell = node("th");
    cell.scope = "row";
    const person = node("div","","person");
    const name = node("span",label(row));
    const notes = [row.id===me && "You", row.nickname && short(row.id)].filter(Boolean);
    if (notes.length) name.append(node("small",notes.join(" · ")));
    person.append(avatar(row.id),name);
    person.title = row.id;
    if (row.id===me) tr.className = "mine";
    cell.append(person);
    const value = node("td",metric==="days" ? row.value : compact(row));
    value.title = Number(row.value).toLocaleString("en");
    tr.append(node("td",row.place),cell,value,node("td",ordinal(percent(row))));
    get("rows").append(tr);
  }
  get("page").textContent = (page*limit+1)+" to "+(page*limit+visible.length)+" of "+rows.length;
  get("back").disabled = page===0;
  get("next").disabled = (page+1)*limit>=rows.length;
  get("find").hidden = !mine(metric);
}

function render() {
  const self = mine(metric);
  get("board").hidden = !data.length;
  if (!data.length) return;
  get("key").textContent = self ? (sample ? "Your sample ID is " : "Your ID is ")+me : data[0].participants+(data[0].participants===1 ? " ID" : " IDs")+" reported usage";

  // Without a personal ID the cards describe everyone who reported.
  const everyone = Chart.totals(series);
  get("metrics").replaceChildren();
  for (const [key,title] of Object.entries(metrics)) {
    const row = mine(key) || {metric:key, value:everyone[key]};
    const btn = node("button",self ? "Your "+title.toLowerCase() : title,"tile");
    btn.type = "button";
    btn.setAttribute("aria-pressed",String(metric===key));
    btn.append(node("strong",self || series.length ? compact(row) : "—"));
    btn.append(node("small",self ? ordinal(row.place)+" of "+row.participants : ""));
    btn.onclick = () => {
      metric=key;
      page=0;
      render();
      get("metrics").querySelector('[aria-pressed="true"]').focus({preventScroll:true});
    };
    get("metrics").append(btn);
  }
  table();
}

get("find").onclick = () => {
  page = Math.floor(data.filter(r=>r.metric===metric).findIndex(r=>r.id===me)/limit);
  table();
  document.querySelector(".mine")?.scrollIntoView({block:"nearest"});
};
get("back").onclick = () => { page--; table(); };
get("next").onclick = () => { page++; table(); };
get("edit").onclick = () => {
  const form = get("editor");
  form.hidden = !form.hidden;
  get("edit").setAttribute("aria-expanded",String(!form.hidden));
  get("nickname").value = mine(metric)?.nickname || "";
  get("reply").textContent = "";
  if (!form.hidden) get("nickname").focus();
};
function preview(nickname) {
  for(const row of data) if(row.id===me) row.nickname=nickname;
  get("nickname").value=nickname;
  page=Math.floor(data.filter(r=>r.metric===metric).findIndex(r=>r.id===me)/limit);
  render();
}
// The browser only proposes a public nickname. The running app asks the
// user to confirm its own ID, then signs and submits directly to the Worker.
async function propose(name) {
  if (sample) return preview(name);
  const reply = get("reply");
  const controls = [get("nickname"), get("propose"), get("clear"), get("edit")];
  controls.forEach(el => el.disabled = true);
  reply.textContent = "Check TokenMon for a confirmation dialog. If prompted, allow this site to connect to the app on this device.";
  try {
    const response = await fetch("http://127.0.0.1:47292/nickname", {
      method: "POST", credentials: "omit", redirect: "error", referrerPolicy: "no-referrer",
      headers: {"X-TokenMon-Nickname": "name=" + name}, signal: AbortSignal.timeout(80000)
    });
    if (response.status === 403) {
      reply.textContent = "Change cancelled or expired.";
    } else if (response.status === 202) {
      reply.textContent = "Change queued. Refresh in a moment. Your name appears once your ID has reported usage.";
    } else {
      reply.textContent = "Couldn’t queue the change. Try again from TokenMon Settings → Data.";
    }
  } catch {
    reply.textContent = "Couldn’t reach TokenMon. Open the latest app with sharing enabled, or set your nickname directly in Settings → Data.";
  } finally {
    controls.forEach(el => el.disabled = false);
  }
}
get("editor").onsubmit = event => {
  event.preventDefault();
  const name = get("nickname").value.trim();
  if (/^[a-zA-Z0-9_-]{1,24}$/.test(name)) propose(name);
  else get("reply").textContent = "Use 1 to 24 letters (A–Z), numbers, underscores or hyphens.";
};
get("clear").onclick = () => propose("");

const Range = window.TokenMonRange;
let selection = Range.fromSearch(location.search), personal = false, previewing = false, loads = 0;
const fmt = new Intl.DateTimeFormat("en",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"});
const Models = window.TokenMonModels;
let tab = new URLSearchParams(location.search).get("tab")==="models" ? "models" : "overall";
let provider = "claude", modelRows = [];
const utc = text => new Date(text+"T00:00:00Z");
const span = r => r ? Math.round((utc(r[1]) - utc(r[0])) / 864e5) + 1 : 7;

get("days").textContent = Range.dayNote(new Date());
const menu = get("period");
menu.append(...Range.PERIODS.map(([key, title]) => new Option(title, key)));

function periods() {
  menu.value = selection.period;
  get("custom").hidden = selection.period!=="custom";
  if (selection.period==="custom") {
    get("from").value = selection.from;
    get("to").value = selection.to;
  }
}

menu.onchange = () => {
  get("invalid").textContent = "";
  if (menu.value!=="custom") return choose({period:menu.value, from:"", to:""});
  // Nothing loads until the dates are chosen.
  const today = Range.iso(new Date());
  const r = Range.range(selection.period, selection.from, selection.to, new Date()) || Range.range("week", "", "", new Date());
  get("custom").hidden = false;
  get("from").max = get("to").max = today;
  get("from").min = get("to").min = Range.CUSTOM_START;
  get("from").value ||= r[0] < Range.CUSTOM_START ? Range.CUSTOM_START : r[0];
  get("to").value ||= r[1];
  get("from").focus();
};

function choose(next) {
  selection = next;
  address();
  periods();
  load();
}

// Keep the period, tab and preview flag in the address bar.
function address() {
  const q = Range.params(selection);
  if (tab==="models") q.set("tab", tab);
  if (previewing) q.set("preview", "");
  const search = q.size ? "?"+q.toString().replace(/preview=(&|$)/, "preview$1") : "";
  history.replaceState(null, "", location.pathname+search+location.hash);
}

function show(next) {
  tab = next;
  for (const b of get("tabs").children) b.setAttribute("aria-pressed", String(b.dataset.tab===tab));
  get("overall").hidden = tab!=="overall";
  get("models").hidden = tab!=="models";
  if (tab==="overall") stand(1);
}

get("custom").onsubmit = event => {
  event.preventDefault();
  const from = get("from").value, to = get("to").value;
  if (!Range.range("custom", from, to, new Date())) {
    get("invalid").textContent = "Choose dates from October 1, 2026 to today (UTC), with the start first.";
    return;
  }
  get("invalid").textContent = "";
  choose({period:"custom", from, to});
};

async function load() {
  const ticket = ++loads;
  const local = Range.range(selection.period, selection.from, selection.to, new Date());
  if (!local) {
    selection = {period:Range.DEFAULT, from:"", to:""};
    return choose(selection);
  }
  sample = previewing;
  page = 0;
  if (!sample) {
    notice("");
    try {
      const params = Range.params(selection);
      if (me) params.set("me", me);
      const res = await fetch("/api/v1/stats"+(params.size ? "?"+params : ""),{credentials:"omit",redirect:"error",signal:AbortSignal.timeout(9000)});
      if (ticket!==loads) return;
      if (!res.ok || !res.headers.get("content-type")?.includes("application/json")) throw Error();
      const from = res.headers.get("X-TokenMon-From"), to = res.headers.get("X-TokenMon-To");
      // An older Worker ignores ?period= and only knows the last 7 days.
      get("range").hidden = !from;
      if (!from && selection.period!==Range.DEFAULT) throw Error();
      const rows = await res.json();
      if (ticket!==loads) return;
      if (!Array.isArray(rows)) throw Error();
      data = rows;
      // The chart sits above the standings, so both appear together.
      await daily(from || local[0], to || local[1], ticket);
      if (ticket!==loads) return;
      community(ticket);
      badge("");
      if (!data.length) notice("No reports in this period yet.", action("Join", () => get("join").click()));
      else if (me && !mine(metric)) notice("No reports for your ID in this period. Showing public standings.", action("Refresh", load));
      else notice("");
    } catch {
      if (ticket!==loads) return;
      if (personal || selection.period!==Range.DEFAULT) {
        data = [];
        render();
        get("trend").hidden = true;
        get("range").hidden = false;
        models(null, null, null);
        badge("Offline");
        notice("Live standings are unavailable. Check back later.", Object.assign(node("a","Explore sample data"),{href:"/leaderboard?preview"}));
        return;
      }
      sample = true;
    }
  }
  if (sample) {
    previewing = true;
    get("range").hidden = false;
    get("propose").textContent = "Try this name";
    get("explain").textContent = "This is a sample. The name stays in this page until you reload, and nothing is sent.";
    data = examples(span(local));
    trend(sampleDays(local[0], local[1], data), local[0], local[1]);
    me = data[6].id;
    models(...sampleModels(data));
    badge("Preview");
    notice("Sample data only. Nothing is published.", Object.assign(node("a","Back to live data"),{href:"/leaderboard"}));
  }
  render();
}

function badge(text) {
  get("badge").textContent = text;
  get("badge").hidden = !text;
}
function notice(text, next) {
  get("notice").textContent = text;
  if (next) get("notice").append(" ", next);
  get("notice").hidden = !text;
}
function action(title, run) {
  const button = node("button",title,"soft");
  button.type = "button";
  button.onclick = run;
  return button;
}

// A list from the stats API, or null when it cannot be had.
async function list(path) {
  try {
    const res = await fetch(path,{credentials:"omit",redirect:"error",signal:AbortSignal.timeout(9000)});
    if (!res.ok || !res.headers.get("content-type")?.includes("application/json")) return null;
    const rows = await res.json();
    return Array.isArray(rows) ? rows : null;
  } catch {
    return null;
  }
}

async function community(ticket) {
  const params = Range.params(selection);
  const query = params.size ? "?"+params : "";
  const [totals, mix, week] = await Promise.all([
    list("/api/v1/stats/models"+query), list("/api/v1/stats/mix"+query), list("/api/v1/stats/weekly")
  ]);
  if (ticket===loads) models(totals, mix, week);
}

function track(shares) {
  const el = node("span","","track");
  for (const [color, share, title] of shares) {
    const part = node("i");
    part.style.width = 100*share+"%";
    part.style.setProperty("--c", color);
    if (title) part.title = title;
    el.append(part);
  }
  return el;
}

// Claude models keep Claude's colour wherever they run; the rest take their provider's.
const PROVIDER_COLOR = {claude: "var(--claude)", cursor: "var(--grok)", opencode: "var(--opencode)", openrouter: "var(--openrouter)"};
const FAMILY_COLOR = {opus: "var(--opus)", sonnet: "var(--sonnet)", other: "var(--other)"};
const modelColor = model => PROVIDER_COLOR[Models.family(model)!=="other" ? "claude" : modelRows.find(r => r.model===model)?.provider] || "var(--other)";

function modelBars(id, entries) {
  const top = entries[0]?.tokens || 1;
  get(id).replaceChildren(...entries.map(m => {
    const li = node("li");
    const value = node("strong",format.format(m.tokens));
    value.title = m.tokens.toLocaleString("en")+" tokens";
    li.append(node("span",Models.name(m.key)), track([[modelColor(m.key), m.tokens/top]]), value);
    return li;
  }));
}

// Draw everything that is grouped by model. A null list hides its card.
function models(totals, mix, week) {
  modelRows = totals || [];
  get("popular").hidden = !modelRows.length;
  modelBars("popular-rows", Models.byModel(modelRows).slice(0,5));

  get("mix").hidden = !mix || !modelRows.length;
  const members = Models.members(mix || []);
  get("mix-empty").hidden = members.length>0;
  get("legend").replaceChildren(...(members.length ? Models.FAMILIES.map(([key,title]) => {
    const li = node("li",title);
    li.style.setProperty("--c", FAMILY_COLOR[key]);
    return li;
  }) : []));
  get("mix-rows").replaceChildren(...members.map(m => {
    const li = node("li");
    const who = node("span","","person");
    who.append(avatar(m.id), node("span",label(m)));
    who.title = m.id;
    li.append(who, track(m.shares.map(s => [FAMILY_COLOR[s.family], s.share, s.title+" "+Math.round(100*s.share)+"%"])));
    return li;
  }));
  providers();

  get("weekly").hidden = !week?.length;
  // The API returns its latest week only.
  if (week?.length) get("week").textContent = "Everyone’s tokens in the week of "+dayLabel.format(utc(week[0].week))+".";
  get("weekly-rows").replaceChildren(...(week || []).map((row, i) => {
    const tr = node("tr");
    const model = node("th",Models.name(row.model));
    model.scope = "row";
    tr.append(node("td",i+1), model, node("td",Models.PROVIDERS.find(p => p[0]===row.provider)?.[1] || row.provider), node("td",Number(row.tokens).toLocaleString("en")));
    return tr;
  }));
}

function providers() {
  const all = Models.byProvider(modelRows);
  const chosen = all.find(p => p.id===provider) || all[0];
  get("providers").replaceChildren(...all.map(p => {
    const btn = node("button",p.title,"tile");
    btn.type = "button";
    btn.setAttribute("aria-pressed", String(p===chosen));
    btn.append(node("strong",format.format(p.tokens)));
    btn.onclick = () => {
      provider = p.id;
      providers();
      get("providers").querySelector('[aria-pressed="true"]').focus({preventScroll:true});
    };
    return btn;
  }));
  get("provider-title").textContent = chosen.title;
  get("provider-empty").hidden = chosen.models.length>0;
  modelBars("provider-rows", chosen.models);
}

// Model totals, mixes and one week that agree with the sample standings.
function sampleModels(standings) {
  const ids = ["claude-sonnet-5-6","claude-opus-5-6","claude-haiku-5-5","composer"];
  const users = standings.filter(r=>r.metric==="tokens");
  const total = users.reduce((n,r)=>n+Number(r.value),0);
  const totals = [["claude",ids[0],.48],["claude",ids[1],.39],["claude",ids[2],.05],["cursor",ids[3],.08]]
    .map(([provider,model,share]) => ({provider, model, tokens:String(Math.round(total*share))}));
  const mix = users.slice(0,5).flatMap((u,i) => [ids[0],ids[1],ids[3]].map((model,k) => ({
    id:u.id, nickname:u.nickname, model, tokens:String(Math.round(Number(u.value)*[.5,.4,.1][(i+k)%3]))
  })));
  const monday = new Date();
  monday.setUTCDate(monday.getUTCDate()-((monday.getUTCDay()+6)%7)-7);
  return [totals, mix, totals.map(t => ({week:Range.iso(monday), ...t}))];
}

const Chart = window.TokenMonChart;
const dayLabel = new Intl.DateTimeFormat("en",{month:"short",day:"numeric",timeZone:"UTC"});
const weekday = new Intl.DateTimeFormat("en",{weekday:"long",month:"short",day:"numeric",timeZone:"UTC"});
let series = [];

// Community totals for the chart. A failure only hides the chart.
async function daily(from, to, ticket) {
  try {
    const params = Range.params(selection);
    const res = await fetch("/api/v1/stats/daily"+(params.size ? "?"+params : ""),{credentials:"omit",redirect:"error",signal:AbortSignal.timeout(9000)});
    if (!res.ok || !res.headers.get("content-type")?.includes("application/json")) throw Error();
    const rows = await res.json();
    if (ticket!==loads) return;
    if (!Array.isArray(rows)) throw Error();
    trend(rows, from, to);
  } catch {
    if (ticket!==loads) return;
    series = [];
    get("trend").hidden = true;
  }
}

// Deterministic sample curve: a weekly rhythm with a slow rise, adding up to the sample standings.
function sampleDays(from, to, standings) {
  const start = from < Range.CUSTOM_START ? Range.CUSTOM_START : from;
  const total = standings.filter(r=>r.metric==="tokens").reduce((n,r)=>n+Number(r.value),0);
  const days = [];
  for (let t = utc(start).getTime(); t <= utc(to).getTime(); t += 864e5) {
    const i = Math.round((t - utc(Range.CUSTOM_START)) / 864e5);
    days.push({t, i, weight: (1 + i / 120) * (new Date(t).getUTCDay() % 6 ? 1 : 0.62) * (1 + 0.18 * Math.sin(i / 2.7))});
  }
  const sum = days.reduce((n,d)=>n+d.weight,0);
  return days.map(d => ({day: Range.iso(new Date(d.t)), tokens: String(Math.round(total * d.weight / sum)), ids: 24 + (d.i * 7) % 9}));
}

function trend(rows, from, to) {
  series = Chart.fill(rows, from, to, selection.period==="all");
  const total = Chart.totals(series).tokens;
  get("trend").hidden = false;
  get("trend-total").textContent = format.format(total)+" tokens";
  get("trend-total").title = total.toLocaleString("en")+" tokens";
  get("trend-rows").replaceChildren(...series.slice().reverse().map(r => {
    const tr = node("tr");
    tr.append(node("td", fmt.format(utc(r.day))), node("td", r.tokens.toLocaleString("en")), node("td", String(r.ids)));
    return tr;
  }));
  draw();
}

// The curve is drawn in a 1000 by 200 box that stretches to the card's width.
const TALL = 200;
let heights = [], pointed = -1, stood = 1, ride = 0;

function draw() {
  cancelAnimationFrame(ride);
  pointed = -1;
  const n = series.length, busy = series.some(r => r.tokens);
  heights = [];
  get("chart").hidden = n < 2 || !busy;
  describe();
  if (get("chart").hidden) return;
  const max = Chart.niceMax(Math.max(...series.map(r => r.tokens)));
  heights = series.map(r => r.tokens / max * TALL);
  const line = Chart.monotonePath(heights.map((h, i) => [i / (n - 1) * 1000, TALL - h]));
  get("line").setAttribute("d", line);
  get("area").setAttribute("d", line+"L1000,"+TALL+"L0,"+TALL+"Z");
  get("ticks").replaceChildren(...[0, max / 2, max].map(v => {
    const tick = node("span", format.format(v));
    tick.style.bottom = v / max * TALL+"px";
    return tick;
  }));
  // Name every day of a week or less; otherwise the ends and the middle. Phones show only those three.
  const middle = Math.round((n - 1) / 2);
  const named = n <= 7 ? series.map((_, i) => i) : [0, middle, n - 1];
  get("chart-days").replaceChildren(...named.map(i => node("span", dayLabel.format(utc(series[i].day)), [0, middle, n - 1].includes(i) ? "" : "extra")));
  stand(1);
}

function describe() {
  const n = series.length, busiest = series.reduce((a, b) => b.tokens > a.tokens ? b : a, series[0]);
  if (!busiest?.tokens) return get("trend-day").replaceChildren();
  const one = n===1 ? series[0] : series[pointed];
  get("trend-day").replaceChildren(
    node("b", one ? weekday.format(utc(one.day)) : "Busiest on "+weekday.format(utc(busiest.day))+"."),
    " "+(one ? format.format(one.tokens)+" tokens from "+one.ids+(one.ids===1 ? " ID" : " IDs") : "Point at a day to see its total.")
  );
}

// The character stands on the curve at x, from 0 (first day) to 1 (last), and leans with it.
const surfer = get("surfer");
function stand(x) {
  if (heights.length < 2) return;
  const [y, rise] = Chart.heightAt(heights, x);
  stood = x;
  surfer.style.left = 100*x+"%";
  surfer.style.bottom = y+1+"px";
  const lean = -Math.atan2(rise * (heights.length - 1), get("plot").clientWidth || 1) * 180 / Math.PI;
  surfer.firstElementChild.style.transform = "rotate("+lean * 0.9+"deg)";
}
function slide(to) {
  cancelAnimationFrame(ride);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return stand(to);
  const from = stood, start = performance.now(), ms = 260 + 620 * Math.abs(to - from);
  const step = now => {
    const t = Math.min(1, Math.max(0, (now - start) / ms));
    stand(from + (to - from) * (1 - (1 - t) ** 3));
    if (t < 1) ride = requestAnimationFrame(step);
  };
  ride = requestAnimationFrame(step);
}
const surf = event => {
  const rect = get("plot").getBoundingClientRect(), last = series.length - 1;
  const i = Math.max(0, Math.min(last, Math.round((event.clientX - rect.left) / rect.width * last)));
  if (i===pointed) return;
  pointed = i;
  describe();
  slide(i / last);
};
get("plot").addEventListener("pointermove", surf);
get("plot").addEventListener("pointerdown", surf);
get("plot").addEventListener("pointerleave", () => { pointed = -1; describe(); slide(1); });

for (const b of get("tabs").children) b.onclick = () => { show(b.dataset.tab); address(); };
get("all-models").onclick = () => { show("models"); address(); scrollTo({top:0}); };

// The Join button only asks the running app to open its own join sheet; the
// request carries nothing and consent happens in the app.
get("join").onclick = () => {
  get("join-reply").textContent = "";
  get("join-steps").hidden = true;
  get("join-dialog").showModal();
};
get("join-close").onclick = () => get("join-dialog").close();
get("join-open").onclick = async () => {
  const button = get("join-open"), reply = get("join-reply");
  button.disabled = true;
  get("join-steps").hidden = true;
  reply.textContent = "If prompted, allow this site to connect to the app on this device.";
  try {
    const response = await fetch("http://127.0.0.1:47292/join", {
      method:"POST", credentials:"omit", redirect:"error", referrerPolicy:"no-referrer", signal:AbortSignal.timeout(20000)
    });
    if (response.status!==202) throw Error();
    reply.textContent = "Continue in TokenMon.";
  } catch {
    reply.textContent = "Couldn’t reach TokenMon. Join from the app instead:";
    get("join-steps").hidden = false;
  } finally {
    button.disabled = false;
  }
};

addEventListener("resize", () => stand(stood));

function init() {
  const fragment = new URLSearchParams(location.hash.slice(1));
  personal = fragment.has("me") || fragment.has("profile");
  if (/^[a-f0-9]{16}$/.test(fragment.get("me"))) me = fragment.get("me");
  if (fragment.has("profile")) {
    history.replaceState(null,"",location.pathname);
    badge("Settings");
    notice("This link is obsolete. To change your public nickname, use Settings → Data in the latest TokenMon.");
    return;
  }
  previewing = !personal && new URLSearchParams(location.search).has("preview");
  show(tab);
  periods();
  load();
}
init();
