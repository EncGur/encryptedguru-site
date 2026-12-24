// Progressive enhancement only. Every page works without this script:
// the More menu is a native <details>, and referral codes remain selectable text.

const normalizePath = (href) => {
  const pathname = new URL(href, location.href).pathname.replace(/\/index\.html$/, "");
  if (pathname === "/") return "/";
  return pathname.replace(/\/+$/, "") + "/";
};

// More menu: add outside-click, Escape, and focus-departure dismissal.
const menus = document.querySelectorAll(".nav-more");
if (menus.length) {
  // Secondary pages live inside More. Mark the active section there, including
  // nested routes, while the direct research links remain authoritative on
  // wide screens and their visible mobile copies mirror that state.
  menus.forEach((menu) => {
    const nav = menu.closest(".nav");
    const current = nav ? nav.querySelector(":scope > a[aria-current='page']") : null;
    const currentPath = current ? normalizePath(current.href) : "";
    const pagePath = normalizePath(location.href);
    menu.querySelectorAll("a").forEach((link) => {
      const linkPath = normalizePath(link.href);
      const sectionMatches = linkPath === "/"
        ? pagePath === "/"
        : pagePath === linkPath || pagePath.startsWith(linkPath);
      if (link.classList.contains("mobile-research")) {
        if (currentPath && linkPath === currentPath) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
      } else if (!currentPath && sectionMatches) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  });

  document.addEventListener("click", (event) => {
    menus.forEach((menu) => {
      if (menu.open && !menu.contains(event.target)) menu.open = false;
    });
  });
  menus.forEach((menu) => {
    // On the living surface the page steps back and the menu is printed in its place.
    let opened = 0;
    menu.addEventListener("toggle", () => {
      opened = scrollY;
      document.documentElement.classList.toggle("menu-open", menu.open);
      globalThis.water?.menu(menu.open);
    });
    addEventListener("scroll", () => {
      if (!menu.open) return;
      const hidden = Math.max(0, menu.querySelector(".nav-more-menu").getBoundingClientRect().bottom - innerHeight);
      if (Math.abs(scrollY - opened) > 90 + hidden) menu.open = false;
    }, { passive: true });
    addEventListener("pageshow", (event) => { if (event.persisted) menu.open = false; });
    menu.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && menu.open) {
        menu.open = false;
        menu.querySelector("summary").focus();
      }
    });
    menu.addEventListener("focusout", (event) => {
      if (event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false;
    });
  });
}

// Copy controls: revealed only when the Clipboard API exists. Focus stays on
// the button (no disabled toggling), and the status text is cleared before it
// is set again so assistive technology re-announces repeated copies.
if (navigator.clipboard && navigator.clipboard.writeText) {
  document.querySelectorAll("[data-copy]").forEach((button) => {
    const holder = button.closest(".referral-value");
    const status = holder ? holder.querySelector(".copy-status") : null;
    button.hidden = false;
    button.addEventListener("click", async () => {
      if (button.dataset.busy) return;
      button.dataset.busy = "1";
      if (status) status.textContent = "";
      let message = "Copied to clipboard.";
      try {
        await navigator.clipboard.writeText(button.dataset.copy);
      } catch (error) {
        message = "Copy unavailable. Select the code or use the link below.";
      }
      if (status) status.textContent = message;
      delete button.dataset.busy;
    });
  });
}

// Research portraits: the person and the lines behind part by a few pixels as
// the pointer crosses the opening. Each moves as a whole, so the picture itself
// is never bent, and both come to rest on whole pixels so it stays sharp.
const portrait = document.querySelector(".opener .page-title-visual");
if (portrait) {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  // How far the lines go one way and the person the other, in pixels. Sideways
  // both only ever move outward, so no gap opens at the edge of the window.
  const REACH = [18, 10, 10, 6];
  const now = [0, 0, 0, 0];
  let goal = [0, 0, 0, 0], frame = 0, last = 0;
  const place = () => {
    portrait.style.setProperty("--behind", `${now[0]}px ${now[1]}px`);
    portrait.style.setProperty("--front", `${now[2]}px ${now[3]}px`);
  };
  const step = (time) => {
    const ease = 1 - Math.exp(-Math.min(50, Math.max(0, time - last)) / 170);
    last = time;
    let moving = false;
    now.forEach((value, k) => {
      const left = goal[k] - value;
      if (Math.abs(left) < 0.06) now[k] = goal[k];
      else { now[k] = value + left * ease; moving = true; }
    });
    place();
    frame = moving ? requestAnimationFrame(step) : 0;
  };
  portrait.closest(".page-title").addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse" || still.matches) return;
    const x = event.clientX / innerWidth, y = event.clientY / innerHeight * 2 - 1;
    const whole = (value) => Math.round(value * devicePixelRatio) / devicePixelRatio;
    goal = [REACH[0] * (1 - x), -REACH[1] * y, REACH[2] * x, REACH[3] * y].map(whole);
    if (!frame) { last = performance.now(); frame = requestAnimationFrame(step); }
  }, { passive: true });
  still.addEventListener("change", () => {
    if (!still.matches) return;
    cancelAnimationFrame(frame);
    frame = 0;
    now.fill(0);
    place();
  });
}
