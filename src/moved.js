// Old addresses that moved. Each is answered with a real redirect, so an old link, a bookmark or a
// search engine lands on the right page at once.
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
  "/careers": "/",   // Careers page taken down
  "/data": "/pricing/#data",             // Stag Hunt Data lives on Pricing
  "/picks": "/pricing/#data",            // Stag Hunt Weekly retired
  "/picks/sample": "/pricing/#data",
  "/picks/students": "/pricing/#data",
  "/learn/how-it-works": "/#watch",   // Replaced by the homepage video
  "/learn/the-group": "/#why-alone",  // Replaced by the homepage video on why each member decides alone
  "/track": "/app#/history",            // The public track record page is retired; Your record is in the app (sign-in needed)
};

// Where an old address went, or null if it never moved.
// "/learn/story", "/learn/story/" and "/learn/story/index.html" are the same address.
export function movedTo(pathname) {
  const key = pathname.replace(/\/index\.html$/, "").replace(/\.html$/, "").replace(/\/+$/, "");
  return Object.hasOwn(MOVED, key) ? MOVED[key] : null;
}
