/* Shared by the browser and the live release check. Only offer named distribution files. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TokenMonPickAsset = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const PLATFORMS = {
    mac: {
      tag: /^v(\d+\.\d+\.\d+)$/i,
      files: v => [
        { name: `TokenMon-${v}.pkg`, label: "PKG installer", detail: "Install TokenMon in Applications." },
        { name: `TokenMon-${v}.zip`, label: "ZIP archive", detail: "Unzip and drag TokenMon to Applications." },
      ],
    },
    windows: {
      tag: /^windows-v(\d+\.\d+\.\d+)$/i,
      files: v => [
        { name: `tokenmon-windows-${v}-x64.msi`, label: "MSI installer", detail: "Install for your user account and add a Start menu shortcut." },
        { name: `tokenmon-windows-${v}-x64.zip`, label: "Portable ZIP", detail: "Extract the folder and run TokenMon.exe." },
      ],
    },
    linux: {
      tag: /^linux-v(\d+\.\d+\.\d+)$/i,
      files: v => ["x86_64", "aarch64"].flatMap(arch => [
        { arch, name: `tokenmon_${v}_${arch === "x86_64" ? "amd64" : "arm64"}.deb`, label: "DEB package", detail: "Ubuntu, Debian, Linux Mint and Pop!_OS" },
        { arch, name: `tokenmon-${v}-1.${arch}.rpm`, label: "RPM package", detail: "Fedora, RHEL, Rocky Linux and AlmaLinux" },
        { arch, name: `tokenmon-linux-${v}-${arch}.tar.gz`, label: "Tar.gz archive", detail: "For any supported distro. Extract and run install.sh." },
      ]),
    },
  };

  // Keep GitHub's release order. Never mix files from different versions.
  function pickAssets(platform, releases) {
    if (!Object.hasOwn(PLATFORMS, platform) || !Array.isArray(releases)) return [];
    const spec = PLATFORMS[platform];
    for (const release of releases) {
      if (!release || release.draft || release.prerelease || !Array.isArray(release.assets)) continue;
      const match = spec.tag.exec(release.tag_name);
      if (!match) continue;
      const version = match[1];
      const [major, minor] = version.split(".").map(Number);
      // Older macOS releases contain the retired Swift client.
      if (platform === "mac" && (major < 1 || (major === 1 && minor < 15))) continue;
      const choices = [];
      for (const file of spec.files(version)) {
        const asset = release.assets.find(a => a && typeof a.name === "string" &&
          a.name.toLowerCase() === file.name.toLowerCase() &&
          typeof a.browser_download_url === "string" && a.browser_download_url.startsWith("https://github.com/tokenmonitor/token_monitor/releases/download/"));
        if (asset) choices.push({ ...file, name: asset.name, url: asset.browser_download_url, size: asset.size, version, tag: release.tag_name });
      }
      if (choices.length) return choices;
    }
    return [];
  }

  return { pickAssets, PLATFORMS };
});
