export { Hub } from "../../src/hub.js";
export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    const hub = env.HUB.get(env.HUB.idFromName("stag-hunt"));
    if (u.pathname === "/ws") {
      const h = new Headers(req.headers);
      h.set("X-Member", JSON.stringify({ id: "m" + u.searchParams.get("id"), name: "x", observer: false }));
      return hub.fetch("https://hub/connect", { headers: h });
    }
    if (u.pathname === "/broadcast") return hub.fetch("https://hub/broadcast", { method: "POST", body: '{"type":"changed","what":"deal","id":"d1"}' });
    return new Response("ok");
  }
};
