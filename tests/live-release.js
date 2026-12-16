#!/usr/bin/env node
/* Live check of the download flow: for each platform, run the same picker the download page uses
 * against the real GitHub releases API, and confirm every expected package is downloadable.
 *
 *   node tests/live-release.js [--version 1.14.0]
 *
 * With --version, every platform must resolve to exactly that version (use it right after a
 * release). Without it, any published release is accepted. Exit 1 when a platform fails. */
const { pickAssets, PLATFORMS } = require("../pick-asset.js");

const API = "https://api.github.com/repos/tokenmonitor/token_monitor/releases?per_page=30";

async function main() {
  const i = process.argv.indexOf("--version");
  const want = i > -1 ? process.argv[i + 1] : null;
  const headers = { Accept: "application/vnd.github+json", "User-Agent": "tokenmon-website-release-check" };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(API, { headers });
  if (!res.ok) throw new Error(`GitHub API answered ${res.status}`);
  const releases = await res.json();

  let failed = false;
  for (const platform of Object.keys(PLATFORMS)) {
    const files = pickAssets(platform, releases);
    if (!files.length || (want && files[0].version !== want)) {
      console.error(platform, "expected", want || "published files", "found", files[0]?.version || "none");
      failed = true;
      continue;
    }
    const version = files[0].version;
    for (const expected of PLATFORMS[platform].files(version)) {
      const file = files.find(f => f.name.toLowerCase() === expected.name.toLowerCase());
      if (!file) {
        console.error("Missing", expected.name);
        failed = true;
        continue;
      }
      const head = await fetch(file.url, { method: "HEAD", redirect: "follow" });
      console.log(platform, head.status, file.name);
      if (!head.ok) failed = true;
    }
  }
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
