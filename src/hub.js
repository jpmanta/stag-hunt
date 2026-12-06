// Real-time hub: one Durable Object holds every member's WebSocket and fans out
// presence and "something changed" events.
//
// Built to stay up under a crowd (Dec 5):
// - Pings are answered by Cloudflare without waking this object (auto-response), so idle
//   open apps cost almost nothing and don't queue up behind real work.
// - "Who's online" is sent at most once a second, and only when it changed. A newcomer
//   gets the list straight away; everyone else gets one combined update for a burst of
//   joins or leaves (after a deploy every app reconnects at once). Before, every join sent
//   the full list to everyone: 1,000 people reconnecting meant about a million messages.
import { DurableObject } from "cloudflare:workers";

const PRESENCE_EVERY_MS = 1000;

export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    try { ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"type":"ping"}', '{"type":"pong"}')); } catch {}
    this.lastPresence = null;   // the list last sent to everyone (lost on hibernation, which only costs one extra send)
  }

  async fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === "/connect") {
      const member = JSON.parse(request.headers.get("X-Member"));
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1]);
      pair[1].serializeAttachment(member);
      try { pair[1].send(this.presenceMessage()); } catch {}   // the newcomer sees who's here right away
      await this.schedulePresence();
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    if (url.pathname === "/broadcast") {
      // A message with `_to` (member ids) goes only to those members.
      let s = await request.text(), to = null;
      try { const m = JSON.parse(s); if (Array.isArray(m._to)) { to = new Set(m._to); delete m._to; s = JSON.stringify(m); } } catch {}
      this.broadcast(s, to);
      return new Response("ok");
    }
    if (url.pathname === "/kick") {
      const { user_id, reconnect } = await request.json();
      for (const ws of this.ctx.getWebSockets()) {
        if (ws.deserializeAttachment()?.id === user_id) try { ws.close(reconnect ? 4002 : 4001, reconnect ? "role" : "removed"); } catch {}
      }
      await this.schedulePresence();
      return new Response("ok");
    }
    return new Response("not found", { status: 404 });
  }

  // Only reached if the auto-response above isn't in place.
  async webSocketMessage(ws, data) {
    let msg;
    try { msg = JSON.parse(data); } catch { return; }
    if (msg.type === "ping") ws.send('{"type":"pong"}');
  }

  async webSocketClose(ws, code) {
    try { ws.close(code === 1005 ? 1000 : code); } catch {}
    await this.schedulePresence();
  }
  async webSocketError() { await this.schedulePresence(); }

  // One alarm at a time: a burst of joins and leaves becomes one presence update.
  async schedulePresence() {
    try {
      if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + PRESENCE_EVERY_MS);
    } catch { this.sendPresence(); }   // if alarms ever fail, fall back to sending now
  }
  async alarm() { this.sendPresence(); }

  presenceMessage() {
    const ids = new Set();
    for (const ws of this.ctx.getWebSockets()) {
      if (ws.readyState === 1) { const m = ws.deserializeAttachment(); if (m && !m.observer) ids.add(m.id); }
    }
    return JSON.stringify({ type: "presence", online: [...ids].sort() });
  }
  sendPresence() {
    const s = this.presenceMessage();
    if (s === this.lastPresence) return;
    this.lastPresence = s;
    this.broadcast(s);
  }

  broadcast(s, to) {
    for (const ws of this.ctx.getWebSockets()) {
      if (to && !to.has(ws.deserializeAttachment()?.id)) continue;
      try { ws.send(s); } catch {}
    }
  }
}
