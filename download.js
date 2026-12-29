(() => {
  "use strict";

  const API = "https://api.github.com/repos/tokenmonitor/token_monitor/releases?per_page=30";
  const platforms = {
    mac: {
      needs: "macOS 14 or later", where: "Look for it in your menu bar.",
      hint: "This build is unsigned, so macOS may warn you the first time you open it. It may also ask to use your saved TokenMon sign-ins in Keychain.",
    },
    windows: {
      needs: "Windows 10 or 11, x64", where: "Look for it in your system tray.",
      hint: "These files are unsigned, so Windows SmartScreen may warn you when you open them.",
    },
    linux: {
      needs: "Linux with glibc 2.28 or later", where: "Look for it in your system tray.",
      hint: "Not on one of these distros? The Tar.gz archive works on any with glibc 2.28 or later.",
    },
  };
  const SEATS = { mac: "20%", windows: "50%", linux: "80%" };

  const $ = sel => document.querySelector(sel);
  const params = new URLSearchParams(location.search);
  const donate = window.TokenMonDonate;
  if (donate.supportUrl(params)) return;
  const donated = params.get("donated");
  if (donated === "monthly" || donated === "once") $("#dlTitle").textContent = "Thank you for supporting TokenMon";

  const links = Array.from(document.querySelectorAll("[data-os]"));
  const options = $("#dlOptions");
  const archs = Array.from(document.querySelectorAll('input[name="arch"]'));
  let platform = null, releases = null, files = [], ducking = 0;

  function select(file) {
    $("#dlFile").textContent = file.name;
    $("#dlLink").href = file.url;
    $("#dlLink").textContent = "Download " + file.label;
  }

  function show() {
    const previous = options.querySelector(":checked")?.value;
    const arch = archs.find(input => input.checked)?.value;
    const available = files.filter(file => platform !== "linux" || file.arch === arch);
    const selected = available.find(file => file.label === previous) || available[0];
    options.replaceChildren(...available.map(file => {
      const row = Object.assign(document.createElement("label"), { className: "pick" });
      const radio = Object.assign(document.createElement("input"), { type: "radio", name: "package", value: file.label, checked: file === selected });
      radio.addEventListener("change", () => select(file));
      const text = document.createElement("span");
      text.append(Object.assign(document.createElement("b"), { textContent: file.label }), Object.assign(document.createElement("small"), { textContent: file.detail }));
      const size = Object.assign(document.createElement("em"), { textContent: file.size ? (file.size / 1e6).toFixed(1) + " MB" : "" });
      row.append(radio, text, size);
      return row;
    }));
    select(selected);
  }

  // He ducks behind the card and pops up above the system you chose.
  function sit(animate) {
    clearTimeout(ducking);
    const move = () => $("#dlLedge").style.setProperty("--spot", SEATS[platform]);
    if (!animate) return move();
    $("#dlBot").classList.add("is-away");
    ducking = setTimeout(() => {
      move();
      ducking = setTimeout(() => $("#dlBot").classList.remove("is-away"), 180);
    }, 260);
  }

  async function choose(next, animate) {
    platform = next;
    const info = platforms[platform];
    for (const link of links) {
      if (link.dataset.os === platform) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    sit(animate);
    $("#dlWhere").textContent = info.where;
    if (!releases) $("#dlStatus").textContent = "Looking for the latest release…";
    try {
      releases ||= fetch(API, { headers: { Accept: "application/vnd.github+json" } }).then(response => {
        if (!response.ok) throw new Error("GitHub API unavailable");
        return response.json();
      });
      const found = window.TokenMonPickAsset.pickAssets(next, await releases);
      if (platform !== next) return;
      if (!found.length) throw new Error("No matching packages");
      files = found;
      const linux = platform === "linux";
      if (linux) {
        for (const input of archs) input.disabled = !files.some(file => file.arch === input.value);
        if (!archs.some(input => input.checked && !input.disabled)) archs.find(input => !input.disabled).checked = true;
      }
      $("#dlCpu").hidden = !linux;
      show();
      $("#dlStatus").textContent = `Version ${files[0].version} for ${info.needs}. Free and open source.`;
      $("#dlHint").textContent = info.hint;
      $("#dlCard").hidden = false;
      $("#dlFallback").hidden = true;
    } catch {
      if (platform !== next) return;
      releases = null;
      $("#dlStatus").textContent = `TokenMon for ${info.needs}. Free and open source.`;
      $("#dlCard").hidden = true;
      $("#dlFallback").hidden = false;
    }
  }

  for (const input of archs) input.addEventListener("change", show);
  for (const link of links) {
    link.href = donate.downloadUrl(link.dataset.os, donated);
    link.addEventListener("click", event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (link.dataset.os === platform) return;
      history.replaceState(null, "", link.href);
      choose(link.dataset.os, true);
    });
  }

  const asked = donate.parsePlatform(params.get("platform"));
  if (asked) choose(asked, false);
})();
