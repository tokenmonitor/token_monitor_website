"use strict";
const metrics = {tokens: "Total tokens", peak: "Busiest day", days: "Active days"};
const limit = 10;
const get = id => document.getElementById(id);
const format = new Intl.NumberFormat("en", {notation:"compact", maximumFractionDigits:2});
const percent = row => row.participants > 1 ? Math.round(100 * row.below / (row.participants - 1)) : null;
const ordinal = n => n === null ? "—" : n + (n >= 11 && n <= 13 ? "th" : ["th","st","nd","rd"][n % 10] || "th");
const compact = row => row.metric === "days" ? row.value + " days" : format.format(Number(row.value));
const short = id => id.slice(0, 6) + "…" + id.slice(-4);
const label = row => row.nickname || short(row.id);
const node = (tag, text, cls) => {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (cls) el.className = cls;
  return el;
};

function avatar(id) {
  const el = node("span", "", "identicon");
  el.setAttribute("aria-hidden", "true");
  el.style.color = "hsl(" + parseInt(id.slice(-4),16) % 360 + " 52% 47%)";
  for (let y=0; y<5; y++) for (const x of [0,1,2,1,0]) {
    el.append(node(parseInt(id[y * 3 + x],16) % 2 ? "i" : "span"));
  }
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
    const cell = node("td");
    const person = node("div","","person");
    const name = node("span",label(row));
    if (row.nickname) name.append(node("small",short(row.id)));
    person.append(avatar(row.id),name);
    person.title = row.id;
    if (row.id===me) {
      tr.className = "mine";
      person.append(node("span",sample ? "Demo" : "You","tag"));
    }
    cell.append(person);
    const value = node("td",metric==="days" ? row.value : compact(row));
    value.title = Number(row.value).toLocaleString("en");
    tr.append(node("td","#"+row.place),cell,value,node("td",ordinal(percent(row))));
    get("rows").append(tr);
  }
  get("page").textContent = (page*limit+1)+"–"+(page*limit+visible.length)+" of "+rows.length;
  get("back").disabled = page===0;
  get("next").disabled = (page+1)*limit>=rows.length;
  get("find").hidden = !mine(metric);
}

function render() {
  const self = mine(metric);
  get("board").hidden = !data.length;
  if (!data.length) return;
  get("name").textContent = self ? label(self) : data[0].participants+" reporting IDs";
  get("avatar").replaceChildren(...(self ? [avatar(me)] : []));
  get("key").textContent = self ? (sample ? "Demo ID " : "")+me : "";

  // Without a personal ID the cards describe everyone who reported.
  const everyone = Chart.totals(series);
  get("metrics").replaceChildren();
  for (const [key,title] of Object.entries(metrics)) {
    const row = mine(key) || {metric:key, value:everyone[key]};
    const btn = node("button",title,"metric");
    btn.type = "button";
    btn.setAttribute("aria-pressed",String(metric===key));
    const bar = node("span","","meter");
    const fill = node("i");
    fill.style.width = (self ? percent(row) ?? 0 : 100)+"%";
    bar.append(fill);
    btn.append(node("strong",self || series.length ? compact(row) : "—"));
    if (self) btn.append(node("small","#"+row.place+" of "+row.participants+" · "+(row.participants>1 ? ordinal(percent(row))+" percentile" : "No peers yet")));
    btn.append(bar);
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
get("editor").onsubmit = event => { event.preventDefault(); propose(get("nickname").value); };
get("clear").onclick = () => propose("");

const Range = window.TokenMonRange;
let selection = Range.fromSearch(location.search), personal = false, previewing = false, loads = 0;
const fmt = new Intl.DateTimeFormat("en",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"});
const Models = window.TokenMonModels;
let tab = new URLSearchParams(location.search).get("tab")==="models" ? "models" : "overall";
let provider = "claude", modelRows = [];
const utc = text => new Date(text+"T00:00:00Z");
const span = r => r ? Math.round((utc(r[1]) - utc(r[0])) / 864e5) + 1 : 7;

function periods() {
  get("periods").replaceChildren();
  for (const [key, title] of Range.PERIODS) {
    const btn = node("button", title, "period");
    btn.type = "button";
    btn.setAttribute("aria-pressed", String(selection.period===key));
    btn.onclick = () => {
      if (key==="custom") {
        const form = get("custom");
        form.hidden = false;
        const today = Range.iso(new Date());
        const r = Range.range(selection.period, selection.from, selection.to, new Date()) || Range.range("week", "", "", new Date());
        get("from").max = get("to").max = today;
        get("from").min = get("to").min = Range.CUSTOM_START;
        get("from").value ||= r[0] < Range.CUSTOM_START ? Range.CUSTOM_START : r[0];
        get("to").value ||= r[1];
        get("from").focus();
        for (const b of get("periods").children) b.setAttribute("aria-pressed", String(b===btn));
        return;
      }
      choose({period:key, from:"", to:""});
    };
    get("periods").append(btn);
  }
  get("custom").hidden = selection.period!=="custom";
  if (selection.period==="custom") {
    get("from").value = selection.from;
    get("to").value = selection.to;
  }
}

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
  if (tab==="overall" && !get("trend").hidden) draw();
}

get("custom").onsubmit = event => {
  event.preventDefault();
  const from = get("from").value, to = get("to").value;
  if (!Range.range("custom", from, to, new Date())) {
    get("invalid").textContent = "Pick dates from Oct 1, 2026 through today (UTC), with the start on or before the end.";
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
    get("edit").textContent = "Try a nickname";
    get("propose").textContent = "Preview name";
    get("explain").textContent = "This sample name stays in the page until you reload. No changes are sent to the app.";
    data = examples(span(local));
    trend(sampleDays(local[0], local[1]), local[0], local[1]);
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
  const button = node("button",title,"btn btn--ghost btn--small");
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
  for (const [family, share, title] of shares) {
    const part = node("i","","f-"+family);
    part.style.width = 100*share+"%";
    if (title) part.title = title;
    el.append(part);
  }
  return el;
}

function modelBars(id, entries) {
  const top = entries[0]?.tokens || 1;
  get(id).replaceChildren(...entries.map(m => {
    const li = node("li");
    const value = node("strong",format.format(m.tokens));
    value.title = m.tokens.toLocaleString("en")+" tokens";
    li.append(node("b",Models.name(m.key)), track([[Models.family(m.key), m.tokens/top]]), value);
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
  get("legend").replaceChildren(...(members.length ? Models.FAMILIES.map(([key,title]) => node("li",title,"f-"+key)) : []));
  get("mix-rows").replaceChildren(...members.map(m => {
    const li = node("li");
    const who = node("span","","person");
    who.append(avatar(m.id), node("b",label(m)));
    who.title = m.id;
    li.append(who, track(m.shares.map(s => [s.family, s.share, s.title+" "+Math.round(100*s.share)+"%"])));
    return li;
  }));
  providers();

  get("weekly").hidden = !week?.length;
  get("weekly-rows").replaceChildren(...(week || []).map((row, i) => {
    const tr = node("tr");
    const model = node("td");
    model.append(node("b",Models.name(row.model)), node("small",Models.PROVIDERS.find(p => p[0]===row.provider)?.[1] || row.provider));
    tr.append(node("td","#"+(i+1)), node("td",dayLabel.format(utc(row.week))), model, node("td",Number(row.tokens).toLocaleString("en")));
    return tr;
  }));
}

function providers() {
  const all = Models.byProvider(modelRows);
  const chosen = all.find(p => p.id===provider) || all[0];
  get("providers").replaceChildren(...all.map(p => {
    const btn = node("button",p.title,"provider p-"+p.id);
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
  const ids = ["claude-sonnet-5-5","claude-opus-5-5","claude-haiku-5-5","composer"];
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
const SVG = "http://www.w3.org/2000/svg";
const dayLabel = new Intl.DateTimeFormat("en",{month:"short",day:"numeric",timeZone:"UTC"});
let series = [];
const svg = (tag, attrs) => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
  return el;
};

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

// Deterministic sample curve: a weekly rhythm with a slow rise.
function sampleDays(from, to) {
  const start = from < Range.CUSTOM_START ? Range.CUSTOM_START : from;
  const rows = [];
  for (let t = utc(start).getTime(), i = 0; t <= utc(to).getTime(); t += 864e5, i++) {
    const weekday = new Date(t).getUTCDay();
    const tokens = Math.round(4.2e9 * (1 + i / 120) * (weekday % 6 ? 1 : 0.62) * (1 + 0.18 * Math.sin(i / 2.7)));
    rows.push({day: new Date(t).toISOString().slice(0, 10), tokens: String(tokens), ids: 24 + (i * 7) % 9});
  }
  return rows;
}

function trend(rows, from, to) {
  series = Chart.fill(rows, from, to, selection.period==="all");
  const total = Chart.totals(series).tokens;
  get("trend").hidden = false;
  get("trend-total").textContent = format.format(total);
  get("trend-total").title = total.toLocaleString("en")+" tokens";
  get("trend-rows").replaceChildren(...series.map(r => {
    const tr = node("tr");
    tr.append(node("td", fmt.format(utc(r.day))), node("td", r.tokens.toLocaleString("en")), node("td", String(r.ids)));
    return tr;
  }));
  draw();
}

function draw() {
  const box = get("chart");
  box.replaceChildren();
  box.hidden = series.length < 2 || !series.some(r => r.tokens);
  if (box.hidden) return;
  const W = Math.max(280, box.clientWidth), H = 200, L = 46, R = 10, T = 12, B = 26;
  const max = Chart.niceMax(Math.max(...series.map(r => r.tokens)));
  const n = series.length;
  const x = i => L + (W - L - R) * i / (n - 1);
  const y = v => T + (H - T - B) * (1 - v / max);
  const root = svg("svg", {viewBox: "0 0 "+W+" "+H, role: "img", "aria-label": "Community tokens per UTC day, "+dayLabel.format(utc(series[0].day))+" to "+dayLabel.format(utc(series[n-1].day))+". The table below lists every value."});
  const defs = svg("defs");
  const grad = svg("linearGradient", {id: "trend-fill", x1: 0, y1: 0, x2: 0, y2: 1});
  grad.append(svg("stop", {offset: "0%", "stop-color": "var(--trend)", "stop-opacity": .26}), svg("stop", {offset: "100%", "stop-color": "var(--trend)", "stop-opacity": 0}));
  defs.append(grad);
  root.append(defs);
  for (const v of [0, max / 2, max]) {
    root.append(svg("line", {class: "grid", x1: L, x2: W - R, y1: y(v), y2: y(v)}));
    const label = svg("text", {class: "axis", x: L - 8, y: y(v) + 4, "text-anchor": "end"});
    label.textContent = format.format(v);
    root.append(label);
  }
  // A date label needs about 60px; narrow charts keep the ends and the middle.
  const ticks = n * 60 <= W ? series.map((_, i) => i) : [0, Math.round((n - 1) / 2), n - 1];
  for (const i of ticks) {
    const label = svg("text", {class: "axis", x: x(i), y: H - 6, "text-anchor": i === 0 ? "start" : i === n - 1 ? "end" : "middle"});
    label.textContent = dayLabel.format(utc(series[i].day));
    root.append(label);
  }
  const line = Chart.monotonePath(series.map((r, i) => [x(i), y(r.tokens)]));
  root.append(svg("path", {class: "area", d: line+"L"+x(n - 1)+","+y(0)+"L"+x(0)+","+y(0)+"Z"}));
  root.append(svg("path", {class: "line", d: line}));
  const cross = svg("line", {class: "cross", y1: T, y2: y(0), visibility: "hidden"});
  const dot = svg("circle", {class: "dot", r: 4.5, visibility: "hidden"});
  root.append(cross, dot);
  const tip = node("div", "");
  tip.id = "tip";
  tip.hidden = true;
  const show = event => {
    const rect = root.getBoundingClientRect();
    const px = (event.clientX - rect.left) * W / rect.width;
    const i = Math.max(0, Math.min(n - 1, Math.round((px - L) / (W - L - R) * (n - 1))));
    const r = series[i];
    for (const [el, k, v] of [[cross, "x1", x(i)], [cross, "x2", x(i)], [dot, "cx", x(i)], [dot, "cy", y(r.tokens)]]) el.setAttribute(k, v);
    cross.setAttribute("visibility", "visible");
    dot.setAttribute("visibility", "visible");
    tip.replaceChildren(node("strong", format.format(r.tokens)+" tokens"), node("span", fmt.format(utc(r.day))+" · "+r.ids+" IDs"));
    tip.hidden = false;
    const left = x(i) * rect.width / W;
    tip.style.left = Math.max(70, Math.min(rect.width - 70, left))+"px";
    tip.style.top = Math.max(0, y(r.tokens) * rect.height / H - 58)+"px";
  };
  root.addEventListener("pointermove", show);
  root.addEventListener("pointerdown", show);
  root.addEventListener("pointerleave", () => {
    cross.setAttribute("visibility", "hidden");
    dot.setAttribute("visibility", "hidden");
    tip.hidden = true;
  });
  box.append(root, tip);
}

let resizing = 0;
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

addEventListener("resize", () => {
  cancelAnimationFrame(resizing);
  resizing = requestAnimationFrame(() => { if (!get("trend").hidden) draw(); });
});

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
