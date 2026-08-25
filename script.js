const yearNodes = Array.from(document.querySelectorAll("[data-current-year]"));
const progressNode = document.querySelector(".scroll-progress");
const headerNode = document.querySelector(".site-header");
const navLinks = Array.from(document.querySelectorAll(".nav-links a"));
const revealNodes = Array.from(document.querySelectorAll("[data-reveal]"));

const currentYear = String(new Date().getFullYear());
yearNodes.forEach((node) => {
  node.textContent = currentYear;
});

const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

function revealAll() {
  revealNodes.forEach((node) => node.classList.add("is-visible"));
}

function setUpReveals() {
  if (reducedMotionQuery.matches || !("IntersectionObserver" in window)) {
    revealAll();
    return;
  }

  const revealObserver = new IntersectionObserver(
    (entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    },
    {
      threshold: 0,
      rootMargin: "0px 0px -8% 0px",
    },
  );

  revealNodes.forEach((node) => revealObserver.observe(node));
}

setUpReveals();
reducedMotionQuery.addEventListener("change", (event) => {
  if (event.matches) revealAll();
});

const linkTargets = navLinks
  .map((link) => {
    const hash = link.getAttribute("href");
    const section = hash && hash.startsWith("#") ? document.querySelector(hash) : null;
    return section ? { link, section, top: 0, bottom: 0 } : null;
  })
  .filter(Boolean);

function measureSections() {
  linkTargets.forEach((target) => {
    const bounds = target.section.getBoundingClientRect();
    target.top = bounds.top + window.scrollY;
    target.bottom = target.top + bounds.height;
  });
}

function updateScrollUI() {
  const doc = document.documentElement;
  const maxScroll = doc.scrollHeight - window.innerHeight;
  const ratio = maxScroll > 0 ? window.scrollY / maxScroll : 0;

  if (progressNode) {
    progressNode.style.transform = `scaleX(${Math.min(Math.max(ratio, 0), 1)})`;
  }

  const headerHeight = headerNode ? headerNode.offsetHeight : 0;
  const offset = window.scrollY + headerHeight + 32;
  const atBottom = maxScroll > 0 && window.scrollY >= maxScroll - 2;
  const lastTarget = linkTargets[linkTargets.length - 1];

  linkTargets.forEach((target) => {
    const isActive = atBottom
      ? target === lastTarget
      : offset >= target.top && offset < target.bottom;
    target.link.classList.toggle("active", isActive);

    if (isActive) {
      target.link.setAttribute("aria-current", "true");
    } else {
      target.link.removeAttribute("aria-current");
    }
  });
}

let frameRequested = false;

function scheduleScrollUI() {
  if (frameRequested) return;
  frameRequested = true;
  window.requestAnimationFrame(() => {
    frameRequested = false;
    updateScrollUI();
  });
}

function remeasureAndUpdate() {
  measureSections();
  updateScrollUI();
}

remeasureAndUpdate();
window.addEventListener("scroll", scheduleScrollUI, { passive: true });
window.addEventListener("resize", remeasureAndUpdate);

if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(remeasureAndUpdate);
}
