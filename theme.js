// Light or dark: follows the system until the visitor picks one with the header button.
// Loaded in <head> so the page never paints in the wrong theme first.
(() => {
  "use strict";

  const KEY = "tokenmon.theme";
  const root = document.documentElement;
  const system = window.matchMedia("(prefers-color-scheme: dark)");
  let picked = null;
  try { picked = localStorage.getItem(KEY); } catch { /* storage may be blocked */ }
  if (picked !== "light" && picked !== "dark") picked = null;

  const theme = () => picked || (system.matches ? "dark" : "light");
  const apply = () => {
    const now = theme();
    root.dataset.theme = now;
    for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.content = now === "dark" ? "#0f0f12" : "#f7f6f3";
    for (const button of document.querySelectorAll("[data-theme-toggle]")) {
      button.hidden = false;
      button.setAttribute("aria-label", now === "dark" ? "Switch to light mode" : "Switch to dark mode");
    }
  };

  apply();
  system.addEventListener("change", apply);
  document.addEventListener("DOMContentLoaded", () => {
    apply();
    for (const button of document.querySelectorAll("[data-theme-toggle]")) {
      button.addEventListener("click", () => {
        picked = theme() === "dark" ? "light" : "dark";
        try { localStorage.setItem(KEY, picked); } catch { /* storage may be blocked */ }
        apply();
      });
    }
  });
})();
