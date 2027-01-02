// Cross-document view transitions and same-origin prefetching only.
// Dark appearance is fixed globally in styles.css with zero local storage.
(() => {
  const root = document.documentElement;

  // A new page spreads from where the hand was, like a ring on water: the
  // header and the leaf stay where they are and only take on the new pigment.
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
})();
