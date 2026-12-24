// Appearance follows the system until the reader chooses otherwise. The choice
// stays in this browser. Loaded before the stylesheet paints, so no flash.
(() => {
  const root = document.documentElement;
  const system = matchMedia("(prefers-color-scheme: dark)");
  let saved = null;
  try { saved = localStorage.getItem("appearance"); } catch { /* storage blocked: follow the system */ }
  if (saved === "dark" || saved === "light") root.dataset.theme = saved;
  if (!CSS.supports("color", "light-dark(#000, #fff)")) return;

  const dark = () => root.dataset.theme ? root.dataset.theme === "dark" : system.matches;
  addEventListener("DOMContentLoaded", () => {
    const menu = document.querySelector(".nav-more-menu");
    if (!menu) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "theme-toggle";
    const show = () => {
      button.textContent = dark() ? "Light appearance" : "Dark appearance";
      if (document.body.classList.contains("opener")) return;
      const canvas = getComputedStyle(document.body).backgroundColor;
      document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => { meta.content = canvas; });
    };
    const change = () => {
      const next = dark() ? "light" : "dark";
      // Choosing what the system already shows returns to following the system.
      const follow = (next === "dark") === system.matches;
      if (follow) delete root.dataset.theme; else root.dataset.theme = next;
      try { follow ? localStorage.removeItem("appearance") : localStorage.setItem("appearance", next); } catch { /* this page only */ }
      show();
    };
    // The new appearance spreads from the button like a ring on water. Where the
    // browser cannot do that, or motion is not wanted, it simply changes.
    button.addEventListener("click", (event) => {
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!document.startViewTransition || calm) { change(); return; }
      const box = button.getBoundingClientRect();
      const x = event.clientX || box.left + box.width / 2, y = event.clientY || box.top + box.height / 2;
      const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) / 0.6;
      const wave = document.startViewTransition(change);
      wave.ready.then(() => {
        globalThis.water?.touch(x, y);
        const from = { maskSize: "0px 0px", maskPosition: `${x}px ${y}px` };
        const to = { maskSize: `${far * 2}px ${far * 2}px`, maskPosition: `${x - far}px ${y - far}px` };
        root.animate([from, to], { duration: 900, easing: "cubic-bezier(0.45, 0, 0.25, 1)", fill: "both", pseudoElement: "::view-transition-new(root)" });
      }).catch(() => { /* interrupted: the appearance has changed all the same */ });
    });
    system.addEventListener("change", show);
    menu.append(button);
    show();
  });
})();
