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
    button.addEventListener("click", () => {
      const next = dark() ? "light" : "dark";
      // Choosing what the system already shows returns to following the system.
      const follow = (next === "dark") === system.matches;
      if (follow) delete root.dataset.theme; else root.dataset.theme = next;
      try { follow ? localStorage.removeItem("appearance") : localStorage.setItem("appearance", next); } catch { /* this page only */ }
      show();
    });
    system.addEventListener("change", show);
    menu.append(button);
    show();
  });
})();
