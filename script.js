const yearNode = document.querySelector("#current-year");
const progressNode = document.querySelector(".scroll-progress");
const navLinks = Array.from(document.querySelectorAll(".nav-links a"));
const revealNodes = Array.from(document.querySelectorAll("[data-reveal]"));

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

    if (!hash || !hash.startsWith("#") || hash.length < 2) {
      return null;
    }

    let section = null;
    try {
      section = document.querySelector(hash);
    } catch (error) {
      // href is not a usable selector (e.g. "#1234"); skip it but keep the rest working.
      console.warn(`Skipping nav link with unusable target "${hash}"`, error);
      return null;
    }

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

  const offset = window.scrollY + 160;
  const atBottom = maxScroll > 0 && window.scrollY >= maxScroll - 2;

  let activeIndex = -1;
  linkTargets.forEach(({ section }, index) => {
    if (offset >= section.offsetTop) {
      activeIndex = index;
    }
  });

  if (atBottom) {
    activeIndex = linkTargets.length - 1;
  }

  linkTargets.forEach(({ link }, index) => {
    link.classList.toggle("active", index === activeIndex);
  });
}

updateScrollUI();
window.addEventListener("scroll", updateScrollUI, { passive: true });
window.addEventListener("resize", updateScrollUI);
