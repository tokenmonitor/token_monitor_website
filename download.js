(() => {
  "use strict";

  const API = "https://api.github.com/repos/tokenmonitor/token_monitor/releases?per_page=30";
  const platforms = {
    mac: {
      label: "macOS 14+",
      hint: "Gatekeeper may warn because this build is unsigned. On first launch, macOS may ask for access to your saved TokenMon sign-ins in Keychain.",
    },
    windows: {
      label: "Windows 10 / 11 · x64",
      hint: "These files are unsigned, so Windows SmartScreen may show a warning when you open them.",
    },
    linux: {
      label: "Linux · glibc 2.28+",
      hint: "Unsure which processor to choose? Run uname -m in a terminal and match the result above.",
    },
  };

  const $ = sel => document.querySelector(sel);
  const params = new URLSearchParams(location.search);
  const donate = window.TokenMonDonate;
  if (donate.supportUrl(params)) return;
  const platform = donate.parsePlatform(params.get("platform"));
  const donated = params.get("donated");
  const donor = donated === "monthly" || donated === "once";
  if (donor) $("#dlTitle").textContent = "Thanks for supporting TokenMon!";
  for (const link of document.querySelectorAll("[data-os]")) {
    link.href = donate.downloadUrl(link.dataset.os, donated);
    if (link.dataset.os === platform) link.setAttribute("aria-current", "page");
  }

  if (!Object.hasOwn(platforms, platform)) return;
  const info = platforms[platform];
  const status = $("#dlStatus");
  const arch = $("#dlArch");
  const options = $("#dlOptions");
  const linux = platform === "linux";

  function select(file) {
    $("#dlFile").textContent = file.name;
    $("#dlLink").href = file.url;
    $("#dlAction").textContent = "Download " + file.label;
  }

  function show(files) {
    const previous = options.querySelector(":checked")?.value;
    const available = files.filter(file => !linux || file.arch === arch.value);
    const selected = available.find(file => file.label === previous) || available[0];
    options.replaceChildren();
    for (const file of available) {
      const row = document.createElement("label");
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = "package";
      radio.value = file.label;
      radio.checked = file === selected;
      radio.addEventListener("change", () => select(file));
      const text = document.createElement("span");
      const detail = document.createElement("small");
      detail.textContent = file.detail;
      text.append(file.label, detail);
      row.append(radio, text);
      options.append(row);
    }
    select(selected);
  }

  async function load() {
    status.textContent = "Looking for the latest release…";
    const response = await fetch(API, { headers: { Accept: "application/vnd.github+json" } });
    if (!response.ok) throw new Error("GitHub API unavailable");
    const files = window.TokenMonPickAsset.pickAssets(platform, await response.json());
    if (!files.length) throw new Error("No matching packages");
    if (linux) {
      for (const option of arch.options) {
        option.disabled = !files.some(file => file.arch === option.value);
      }
      if (arch.selectedOptions[0]?.disabled || !arch.value) arch.value = files[0].arch;
      arch.addEventListener("change", () => show(files));
      $("#dlCpu").hidden = false;
    }
    show(files);
    status.textContent = `Version ${files[0].version} · ${info.label}`;
    $("#dlHint").textContent = info.hint;
    $("#dlCard").hidden = false;
  }

  load().catch(() => {
    status.textContent = "Couldn’t load the packages for this platform. Try again or check GitHub Releases.";
    $("#dlFallback").hidden = false;
  });
})();
