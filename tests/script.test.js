const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const scriptSource = fs.readFileSync(path.join(__dirname, "..", "script.js"), "utf-8");

function createClassList() {
  const classes = new Set();
  return {
    add: (name) => classes.add(name),
    toggle: (name, force) => {
      if (force === undefined) {
        classes.has(name) ? classes.delete(name) : classes.add(name);
      } else if (force) {
        classes.add(name);
      } else {
        classes.delete(name);
      }
      return classes.has(name);
    },
    contains: (name) => classes.has(name)
  };
}

function createElement(overrides = {}) {
  return {
    classList: createClassList(),
    style: {},
    textContent: "",
    getAttribute: () => null,
    ...overrides
  };
}

function createEnvironment(options = {}) {
  const {
    prefersReducedMotion = false,
    hasIntersectionObserver = true,
    scrollY = 0,
    innerHeight = 800,
    scrollHeight = 2000,
    sections = {}
  } = options;

  const yearNode = createElement();
  const progressNode = createElement();
  const revealNodes = [createElement(), createElement()];
  const navLinks = Object.keys(sections).map((hash) =>
    createElement({ getAttribute: () => hash })
  );

  const listeners = {};
  const observed = [];

  class FakeIntersectionObserver {
    constructor(callback) {
      this.callback = callback;
      FakeIntersectionObserver.instances.push(this);
    }
    observe(target) {
      observed.push(target);
    }
    unobserve() {}
  }
  FakeIntersectionObserver.instances = [];

  const documentStub = {
    documentElement: { scrollHeight },
    querySelector: (selector) => {
      if (selector === "#current-year") return yearNode;
      if (selector === ".scroll-progress") return progressNode;
      return sections[selector] || null;
    },
    querySelectorAll: (selector) => {
      if (selector === ".nav-links a") return navLinks;
      if (selector === "[data-reveal]") return revealNodes;
      return [];
    }
  };

  const windowStub = {
    matchMedia: () => ({ matches: prefersReducedMotion }),
    scrollY,
    innerHeight,
    addEventListener: (eventName, handler) => {
      listeners[eventName] = handler;
    }
  };

  if (hasIntersectionObserver) {
    windowStub.IntersectionObserver = FakeIntersectionObserver;
  }

  const context = {
    document: documentStub,
    window: windowStub,
    Date,
    Math,
    Array
  };
  if (hasIntersectionObserver) {
    context.IntersectionObserver = FakeIntersectionObserver;
  }

  vm.createContext(context);
  vm.runInContext(scriptSource, context);

  return {
    yearNode,
    progressNode,
    revealNodes,
    navLinks,
    listeners,
    observed,
    observerInstances: FakeIntersectionObserver.instances,
    context
  };
}

test("sets the current year in the footer", () => {
  const env = createEnvironment();
  assert.strictEqual(env.yearNode.textContent, new Date().getFullYear());
});

test("observes reveal nodes when IntersectionObserver is available", () => {
  const env = createEnvironment();
  assert.strictEqual(env.observed.length, env.revealNodes.length);
  env.revealNodes.forEach((node) => {
    assert.strictEqual(node.classList.contains("is-visible"), false);
  });
});

test("marks reveal nodes visible immediately when reduced motion is preferred", () => {
  const env = createEnvironment({ prefersReducedMotion: true });
  env.revealNodes.forEach((node) => {
    assert.strictEqual(node.classList.contains("is-visible"), true);
  });
});

test("marks reveal nodes visible when IntersectionObserver is unavailable", () => {
  const env = createEnvironment({ hasIntersectionObserver: false });
  env.revealNodes.forEach((node) => {
    assert.strictEqual(node.classList.contains("is-visible"), true);
  });
});

test("observer callback reveals intersecting entries and skips others", () => {
  const env = createEnvironment();
  const observer = env.observerInstances[0];
  const [first, second] = env.revealNodes;

  observer.callback(
    [
      { isIntersecting: true, target: first },
      { isIntersecting: false, target: second }
    ],
    observer
  );

  assert.strictEqual(first.classList.contains("is-visible"), true);
  assert.strictEqual(second.classList.contains("is-visible"), false);
});

test("updates scroll progress bar based on scroll position", () => {
  const env = createEnvironment({ scrollY: 600, innerHeight: 800, scrollHeight: 2000 });
  assert.strictEqual(env.progressNode.style.transform, "scaleX(0.5)");
});

test("clamps scroll progress to zero when the page does not scroll", () => {
  const env = createEnvironment({ scrollY: 0, innerHeight: 800, scrollHeight: 800 });
  assert.strictEqual(env.progressNode.style.transform, "scaleX(0)");
});

test("marks the nav link for the section containing the scroll offset active", () => {
  const sections = {
    "#about": { offsetTop: 0, offsetHeight: 500 },
    "#projects": { offsetTop: 500, offsetHeight: 500 }
  };
  const env = createEnvironment({ scrollY: 400, sections });

  const aboutLink = env.navLinks.find((link) => link.getAttribute() === "#about");
  const projectsLink = env.navLinks.find((link) => link.getAttribute() === "#projects");

  assert.strictEqual(aboutLink.classList.contains("active"), false);
  assert.strictEqual(projectsLink.classList.contains("active"), true);
});

test("registers scroll and resize listeners that update the UI", () => {
  const sections = {
    "#about": { offsetTop: 0, offsetHeight: 500 }
  };
  const env = createEnvironment({ scrollY: 0, sections });
  assert.strictEqual(typeof env.listeners.scroll, "function");
  assert.strictEqual(typeof env.listeners.resize, "function");

  const aboutLink = env.navLinks[0];
  assert.strictEqual(aboutLink.classList.contains("active"), true);

  env.context.window.scrollY = 900;
  env.listeners.scroll();
  assert.strictEqual(aboutLink.classList.contains("active"), false);
});
