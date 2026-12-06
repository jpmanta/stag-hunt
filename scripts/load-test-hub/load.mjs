import WebSocket from "ws";
const [port, N] = [process.argv[2], +process.argv[3]];
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let msgs = 0, presence = 0, gotB = 0, pongs = 0;
const socks = [];
const t0 = Date.now();
await Promise.all(Array.from({ length: N }, (_, i) => new Promise((res) => {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?id=${i}`);
  ws.on("message", (d) => { msgs++; const m = JSON.parse(d); if (m.type === "presence") presence++; if (m.type === "changed") gotB++; if (m.type === "pong") pongs++; });
  ws.on("open", () => { socks.push(ws); res(); }); ws.on("error", () => res());
})));
const tOpen = Date.now() - t0;
await sleep(3000);
const joinMsgs = presence;
// one broadcast
presence = 0; const tb = Date.now(); await fetch(`http://127.0.0.1:${port}/broadcast`, { method: "POST" });
while (gotB < socks.length && Date.now() - tb < 20000) await sleep(20);
const tBroad = Date.now() - tb;
// everyone pings
const tp = Date.now(); socks.forEach(s => s.send('{"type":"ping"}'));
while (pongs < socks.length && Date.now() - tp < 20000) await sleep(20);
const tPing = Date.now() - tp;
// half leave at once
presence = 0; socks.slice(0, N / 2).forEach(s => s.close()); await sleep(3000);
const leaveMsgs = presence;
console.log(JSON.stringify({ N, connected: socks.length, openMs: tOpen, presenceMsgsOnJoin: joinMsgs, broadcastAllMs: tBroad, broadcastReached: gotB, pingAllMs: tPing, presenceMsgsOnHalfLeave: leaveMsgs }));
socks.forEach(s => s.close()); process.exit(0);
