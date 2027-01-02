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
      // Measure overflow at the opening position so scrolling does not shrink its own allowance.
      const delta = scrollY - opened;
      const bottom = menu.querySelector(".nav-more-menu").getBoundingClientRect().bottom;
      const overflow = Math.max(0, bottom + delta - innerHeight);
      if (Math.abs(delta) > 90 + overflow) menu.open = false;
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
    const baseLabel = button.textContent;
    let resetTimer = 0;
    button.hidden = false;
    button.addEventListener("click", async () => {
      if (button.dataset.busy) return;
      button.dataset.busy = "1";
      clearTimeout(resetTimer);
      delete button.dataset.copied;
      if (status) status.textContent = "";
      let message = "Copied to clipboard.";
      let copied = true;
      try {
        await navigator.clipboard.writeText(button.dataset.copy);
      } catch (error) {
        copied = false;
        message = "Copy unavailable. Select the code or use the link below.";
      }
      if (copied) {
        button.dataset.copied = "true";
        button.textContent = "Copied";
        resetTimer = setTimeout(() => {
          button.textContent = baseLabel;
          delete button.dataset.copied;
        }, 1800);
      }
      if (status) status.textContent = message;
      delete button.dataset.busy;
    });
  });
}
