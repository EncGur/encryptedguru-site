// Appearance follows the system until the reader chooses otherwise. The choice
// stays in this browser. Loaded before the stylesheet paints, so no flash.
(() => {
  const root = document.documentElement;
  const system = matchMedia("(prefers-color-scheme: dark)");
  let saved = null;
  try { saved = localStorage.getItem("appearance"); } catch { /* storage blocked: follow the system */ }
  if (saved === "dark" || saved === "light") root.dataset.theme = saved;

  // A new page, or a new appearance, spreads from where the hand was, like a ring on
  // water: the header and the leaf stay where they are and only take on the new pigment.
  // Where the browser cannot do that, or motion is not wanted, it simply changes.
  const ring = (wave, x, y) => wave.ready.then(() => {
    const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) / 0.68;
    globalThis.water?.touch(x, y);
    const from = { maskSize: "0px 0px", maskPosition: `${x}px ${y}px` };
    const to = { maskSize: `${far * 2}px ${far * 2}px`, maskPosition: `${x - far}px ${y - far}px` };
    root.animate([from, to], { duration: 900, easing: "cubic-bezier(0.45, 0, 0.25, 1)", fill: "both", pseudoElement: "::view-transition-new(root)" });
  }).catch(() => { /* interrupted: the change has happened all the same */ });

  const inside = (event) => {
    const link = event.target.closest?.("a[href]");
    return link && link.origin === location.origin && link.pathname !== location.pathname && !link.target && !link.hasAttribute("download") ? link : null;
  };
  addEventListener("click", (event) => {
    const link = inside(event);
    if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const box = link.getBoundingClientRect();
    try { sessionStorage.setItem("ring", `${event.clientX || box.left + box.width / 2},${event.clientY || box.top + box.height / 2}`); } catch { /* spreads from the top */ }
  });
  addEventListener("pagereveal", (event) => {
    let at = null;
    try { at = sessionStorage.getItem("ring"); sessionStorage.removeItem("ring"); } catch { /* as above */ }
    if (!event.viewTransition) return;
    const [x, y] = at ? at.split(",").map(Number) : [innerWidth / 2, 0];
    ring(event.viewTransition, x, y);
  });
  // The page a link leads to is fetched while the hand is still on its way.
  const known = new Set();
  const ready = async (event) => {
    const link = inside(event), path = link?.pathname;
    if (!link || known.has(path) || navigator.connection?.saveData) return;
    known.add(path);
    try {
      const next = new DOMParser().parseFromString(await (await fetch(path)).text(), "text/html");
      const fits = (node) => !node.getAttribute("media") || matchMedia(node.getAttribute("media")).matches;
      const source = [...next.querySelectorAll(".page-title-visual source")].find(fits);
      const all = [...next.querySelectorAll('link[rel="preload"][as="image"]')].filter(fits).map((node) => node.getAttribute("href"));
      if (source) all.push(source.getAttribute("srcset"));
      all.forEach((address) => { new Image().src = address; });
    } catch { /* the page will load in its own time */ }
  };
  for (const kind of ["pointerover", "touchstart", "focusin"]) addEventListener(kind, ready, { passive: true });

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
    button.addEventListener("click", (event) => {
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!document.startViewTransition || calm) { change(); return; }
      const box = button.getBoundingClientRect();
      const x = event.clientX || box.left + box.width / 2, y = event.clientY || box.top + box.height / 2;
      ring(document.startViewTransition(change), x, y);
    });
    system.addEventListener("change", show);
    menu.append(button);
    show();
  });
})();
