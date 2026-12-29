// The TokenMon character: his eyes follow the pointer wherever he appears, and
// [data-glad] controls make the one inside [data-mascot] smile.
(() => {
  "use strict";

  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0;
  addEventListener("pointermove", (event) => {
    if (frame || calm.matches) return;
    const { clientX: x, clientY: y } = event;
    frame = requestAnimationFrame(() => {
      frame = 0;
      for (const eyes of document.querySelectorAll(".bot-eyes")) {
        const box = eyes.ownerSVGElement.getBoundingClientRect();
        if (!box.width) continue;
        const dx = x - (box.left + box.width / 2), dy = y - (box.top + box.height / 2);
        const far = Math.hypot(dx, dy) || 1, reach = Math.min(1, far / 260);
        eyes.setAttribute("transform", `translate(${(dx / far * 11 * reach).toFixed(1)} ${(dy / far * 7 * reach).toFixed(1)})`);
      }
    });
  }, { passive: true });

  const bot = document.querySelector("[data-mascot]");
  if (!bot) return;
  const smile = (on) => bot.classList.toggle("is-glad", on);
  bot.addEventListener("click", () => smile(!bot.classList.contains("is-glad")));
  for (const control of document.querySelectorAll("[data-glad]")) {
    for (const type of ["pointerenter", "focus"]) control.addEventListener(type, () => smile(true));
    for (const type of ["pointerleave", "blur"]) control.addEventListener(type, () => smile(false));
  }
})();
