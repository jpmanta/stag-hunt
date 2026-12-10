// Old addresses that moved. Each is answered with a real redirect, so an old link, a bookmark or a
// search engine lands on the right page at once. They used to be small pages that forwarded the reader.
// Keys are written without the last slash.
// No imports, so Node can test it.
const MOVED = {
  "/learn/story": "/learn/the-game/",
  "/learn/payoff-board": "/learn/the-game/",
  "/learn/best-responses": "/learn/the-game/",
  "/learn/first-principles": "/learn/the-game/",
  "/learn/two-equilibria": "/learn/the-proof/",
  "/learn/trust-threshold": "/learn/the-proof/",
  "/learn/tipping-point": "/learn/the-proof/",
  "/learn/safe-vs-best": "/learn/why-groups-settle/",
  "/learn/group-size": "/learn/why-groups-settle/",
  "/learn/summary": "/learn/why-groups-settle/",
  "/account": "/app#/profile",
  "/careers": "/",   // Dec 7, 2026: careers page taken down
  "/data": "/pricing/",             // Dec 9, 2026: Data is off Pricing for now; old links land on Pricing
  "/picks": "/pricing/",            // Dec 9, 2026: Stag Hunt Weekly retired (its pages are on branch keep-the-weekly-2026-12-09)
  "/picks/sample": "/pricing/",
  "/picks/students": "/pricing/",
};

// Where an old address went, or null if it never moved.
// "/learn/story", "/learn/story/" and "/learn/story/index.html" are the same address.
export function movedTo(pathname) {
  const key = pathname.replace(/\/index\.html$/, "").replace(/\.html$/, "").replace(/\/+$/, "");
  return Object.hasOwn(MOVED, key) ? MOVED[key] : null;
}
