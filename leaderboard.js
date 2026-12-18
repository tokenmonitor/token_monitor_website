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
  get("title").textContent = metrics[metric];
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
  get("comparison").hidden = get("board").hidden = !data.length;
  if (!data.length) return;
  get("name").textContent = self ? label(self) : "Community totals";
  get("avatar").replaceChildren(...(self ? [avatar(me)] : []));
  get("key").textContent = self ? (sample ? "Demo ID " : "Public ID ")+me : data[0].participants+" reporting IDs";

  get("metrics").replaceChildren();
  for (const [key,title] of Object.entries(metrics)) {
    const row = mine(key) || data.find(r=>r.metric===key);
    const btn = node("button",title,"metric");
    btn.setAttribute("aria-pressed",String(metric===key));
    const detail = self ? "#"+row.place+" of "+row.participants+" · "+(row.participants>1 ? ordinal(percent(row))+" percentile" : "No peers yet") : "Highest reported";
    const bar = node("span","","meter");
    const fill = node("i");
    fill.style.width = (percent(row) ?? 0)+"%";
    bar.append(fill);
    btn.append(node("strong",compact(row)),node("small",detail),bar);
    btn.onclick = () => {
      metric=key;
      page=0;
      render();
      get("metrics").querySelector('[aria-pressed="true"]').focus({preventScroll:true});
    };
    get("metrics").append(btn);
  }
  get("insight").textContent = self && self.participants>1 ?
    (sample ? "This example ranks" : "Your ID ranks")+" above "+self.below+" of "+(self.participants-1)+" other IDs for "+metrics[metric].toLowerCase()+"." :
    "Select a metric to sort the standings. Equal values share the same place.";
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
const utc = text => new Date(text+"T00:00:00Z");
const span = r => r ? Math.round((utc(r[1]) - utc(r[0])) / 864e5) + 1 : 7;

function describe(from, to) {
  const title = Range.PERIODS.find(p => p[0]===selection.period)[1];
  if (selection.period==="all") return "All reported days · UTC";
  const dates = from===to ? fmt.format(utc(from)) : fmt.formatRange(utc(from), utc(to));
  const note = {day:"Yesterday and today", week:"Last 7 days including today", "30d":"Last 30 days including today"}[selection.period] || title;
  return dates+" · "+note+" · UTC";
}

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
        get("from").min = get("to").min = "1970-01-01";
        get("from").value ||= r[0];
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
  const q = Range.params(selection);
  if (previewing) q.set("preview", "");
  const search = q.size ? "?"+q.toString().replace(/preview=(&|$)/, "preview$1") : "";
  history.replaceState(null, "", location.pathname+search+location.hash);
  periods();
  load();
}

get("custom").onsubmit = event => {
  event.preventDefault();
  const from = get("from").value, to = get("to").value;
  if (!Range.range("custom", from, to, new Date())) {
    get("invalid").textContent = "Pick a start date on or before the end date, and no later than today (UTC).";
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
  get("dates").textContent = describe(local[0], local[1]);
  sample = previewing;
  page = 0;
  if (!sample) {
    get("notice").textContent = "Loading standings…";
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
      if (from && to) get("dates").textContent = describe(from, to);
      const rows = await res.json();
      if (ticket!==loads) return;
      if (!Array.isArray(rows)) throw Error();
      data = rows;
      get("weekly").hidden = false;
      get("badge").textContent = "Public reports";
      get("notice").textContent = !data.length ? "No reports in this period yet." :
        me && !mine(metric) ? "No reports for your ID in this period. Showing public standings." :
        "Opt-in reports · Top 100 per metric"+(me ? " and your place" : "");
    } catch {
      if (ticket!==loads) return;
      if (personal || selection.period!==Range.DEFAULT) {
        data = [];
        render();
        get("range").hidden = false;
        get("badge").textContent = "Offline";
        get("notice").textContent = "Live standings are unavailable. Check back later.";
        get("notice").append(" ",Object.assign(node("a","Explore sample data"),{href:"/leaderboard?preview"}));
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
    me = data[6].id;
    get("badge").textContent = "Preview";
    get("notice").textContent = "Sample data only. Try a nickname or select a metric to see how this example compares. Nothing is published.";
  }
  get("profile").hidden = false;
  render();
}

function init() {
  const fragment = new URLSearchParams(location.hash.slice(1));
  personal = fragment.has("me") || fragment.has("profile");
  if (/^[a-f0-9]{16}$/.test(fragment.get("me"))) me = fragment.get("me");
  if (fragment.has("profile")) {
    history.replaceState(null,"",location.pathname);
    get("badge").textContent = "Settings";
    get("notice").textContent = "This link is obsolete. To change your public nickname, use Settings → Data in the latest TokenMon.";
    return;
  }
  previewing = !personal && new URLSearchParams(location.search).has("preview");
  periods();
  load();
}
init();
