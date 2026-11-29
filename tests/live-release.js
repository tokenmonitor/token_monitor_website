#!/usr/bin/env node
/* Live check of the download flow: for each platform, run the same picker the download page uses
 * against the real GitHub releases API, and confirm the chosen installer URL really downloads.
 *
 *   node tests/live-release.js [--version 1.14.0]
 *
 * With --version, every platform must resolve to exactly that version (use it right after a
 * release). Without it, any published release is accepted. Exit 1 when a platform fails. */
const { pickAsset, PLATFORMS } = require("../pick-asset.js");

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
    const got = pickAsset(platform, releases);
    let line;
    if (!got) {
      line = "NO MATCHING PUBLISHED RELEASE";
      failed = true;
    } else if (want && got.version !== want) {
      line = `FOUND ${got.version}, expected ${want} (${got.name})`;
      failed = true;
    } else {
      const head = await fetch(got.url, { method: "HEAD", redirect: "follow" });
      line = `${head.ok ? "ok" : `DOWNLOAD FAILED (${head.status})`}  ${got.name}  v${got.version}`;
      if (!head.ok) failed = true;
    }
    console.log(`${platform.padEnd(10)} ${line}`);
  }
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
