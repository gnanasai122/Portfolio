const selectAll = (selector) => Array.from(document.querySelectorAll(selector));
const yearNode = document.querySelector("#current-year");
const progressNode = document.querySelector(".scroll-progress");
const navLinks = selectAll(".nav-links a");
const revealNodes = selectAll("[data-reveal]");

if (yearNode) {
  yearNode.textContent = new Date().getFullYear();
}

const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

if (!prefersReducedMotion && "IntersectionObserver" in window) {
  const revealObserver = new IntersectionObserver(
    (entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    },
    {
      threshold: 0.18,
      rootMargin: "0px 0px -8% 0px",
    },
  );

  revealNodes.forEach((node) => revealObserver.observe(node));
} else {
  revealNodes.forEach((node) => node.classList.add("is-visible"));
}

const linkTargets = navLinks
  .map((link) => {
    const hash = link.getAttribute("href");
    const section = hash ? document.querySelector(hash) : null;
    return section ? { link, section } : null;
  })
  .filter(Boolean);

function updateScrollUI() {
  const doc = document.documentElement;
  const maxScroll = doc.scrollHeight - window.innerHeight;
  const ratio = maxScroll > 0 ? window.scrollY / maxScroll : 0;

  if (progressNode) {
    progressNode.style.transform = `scaleX(${Math.min(Math.max(ratio, 0), 1)})`;
  }

  const atBottom = maxScroll - window.scrollY <= 2;
  const offset = window.scrollY + 160;

  linkTargets.forEach(({ link, section }, index) => {
    const top = section.offsetTop;
    const bottom = top + section.offsetHeight;
    const isLast = index === linkTargets.length - 1;
    const isActive = atBottom ? isLast : offset >= top && offset < bottom;
    link.classList.toggle("active", isActive);
  });
}

updateScrollUI();
window.addEventListener("scroll", updateScrollUI, { passive: true });
window.addEventListener("resize", updateScrollUI);
