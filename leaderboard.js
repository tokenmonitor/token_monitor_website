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
function examples() {
  const names = ["fern", "", "orbit", "olive", "", "northstar", "", "cedar", "dusk", "", "atlas", "river"];
  const users = Array.from({length: 32}, (_,i) => {
    const id = ((BigInt(i+1)*0x9e3779b97f4a7c15n) & 0xffffffffffffffffn).toString(16).padStart(16,"0");
    const days = 7 - (i*5 % 6);
    const tokens = Math.round(3100000000 / (i+1) ** 1.25);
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
  get("edit").hidden = !self;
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
  get("nickname").value = mine(metric).nickname;
  if (!form.hidden) get("nickname").focus();
};
function preview(nickname) {
  for(const row of data) if(row.id===me) row.nickname=nickname;
  get("nickname").value=nickname;
  page=Math.floor(data.filter(r=>r.metric===metric).findIndex(r=>r.id===me)/limit);
  render();
}
get("editor").onsubmit = event => { event.preventDefault(); preview(get("nickname").value); };
get("clear").onclick = () => preview("");

// A signed, single-purpose change from Settings. No seed or reusable login token.
function review(proof) {
  get("review").hidden=false;
  get("confirm").hidden=true;
  get("change").textContent="Invalid or expired change. Start again from TokenMon Settings.";
  const parts = /^([a-f0-9]{64})\.([a-f0-9]{128})\.([a-f0-9]{2,384})$/.exec(proof);
  if (!parts) return;
  const [,key,signature,hex]=parts;
  const body=hex.replace(/../g, pair=>String.fromCharCode(parseInt(pair,16)));
  let change;
  try {change=JSON.parse(body);} catch {return;}
  if (!Number.isSafeInteger(change?.changed_ms) || Math.abs(Date.now()-change.changed_ms)>300000 ||
      typeof change.nickname!=="string" || !/^[a-zA-Z0-9_-]{0,24}$/.test(change.nickname)) return;
  me=key.slice(0,16);
  get("change").textContent=(change.nickname ? "Publish “"+change.nickname+"” for " : "Remove the nickname for ")+me+"?";
  get("confirm").hidden=false;
  get("confirm").disabled=true;
  get("confirm").onclick=async()=>{
    get("confirm").disabled=true;
    try {
      const response=await fetch("/api/v1/stats/profile",{method:"POST",redirect:"error",credentials:"omit",
        headers:{"Content-Type":"application/json","X-TokenMon-Key":key,"X-TokenMon-Signature":signature},body});
      if(response.status!==202) throw Error();
      get("result").textContent="Change queued. Refresh the standings in a moment.";
      history.replaceState(null,"","#me="+me);
      get("confirm").hidden=true;
    } catch {
      get("result").textContent="Couldn’t submit the change. Try again from the app.";
      get("confirm").disabled=false;
    }
  };
}

async function init() {
  const fragment=new URLSearchParams(location.hash.slice(1));
  const personal=fragment.has("me") || fragment.has("profile");
  if (/^[a-f0-9]{16}$/.test(fragment.get("me"))) me=fragment.get("me");
  if (fragment.has("profile")) {
    history.replaceState(null,"",location.pathname);
    review(fragment.get("profile"));
  }
  const end=new Date();
  end.setUTCDate(end.getUTCDate()-1);
  const start=new Date(end);
  start.setUTCDate(end.getUTCDate()-6);
  const fmt=new Intl.DateTimeFormat("en",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"});
  get("dates").textContent=fmt.formatRange(start,end)+" · Seven complete days · UTC";
  sample=!personal && new URLSearchParams(location.search).has("preview");
  if (!sample) {
    try {
      const res=await fetch("/api/v1/stats"+(me ? "?me="+me : ""),{credentials:"omit",redirect:"error",signal:AbortSignal.timeout(9000)});
      if(!res.ok || !res.headers.get("content-type")?.includes("application/json")) throw Error();
      const rows=await res.json();
      if(!Array.isArray(rows)) throw Error();
      data=rows;
      get("confirm").disabled=false;
      get("weekly").hidden=false;
      get("badge").textContent="Public reports";
      get("notice").textContent=!data.length ? "No reports for this week yet." :
        me && !mine(metric) ? "No completed days for your ID this week. Showing public standings." :
        "Opt-in reports · Top 100 per metric"+(me ? " and your place" : "");
    } catch {
      if (personal) {
        get("badge").textContent="Offline";
        get("notice").textContent="Live standings are unavailable. No rank or nickname change has been confirmed.";
        get("confirm").disabled=true;
        get("notice").append(" ",Object.assign(node("a","Explore sample data"),{href:"/leaderboard?preview"}));
        return;
      }
      sample=true;
    }
  }
  if (sample) {
    data=examples();
    me=data[6].id;
    get("badge").textContent="Preview";
    get("notice").textContent="Sample data only. Try a nickname or select a metric to see how this example compares. Nothing is published.";
  }
  render();
}
init();
