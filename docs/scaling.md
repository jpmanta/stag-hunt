# Holding up under a traffic spike

## What would break first
Stack: one Worker (scales on its own), one D1 database, one `Hub` Durable Object (`idFromName("stag-hunt")`) holding every open app's WebSocket.

The Hub was the weak spot. Every join or leave sent the full "who's online" list to everyone, so N people arriving at once meant about N² messages. That happens on every deploy, because all sockets drop and reconnect together.

## Changes
- `src/hub.js`
  - Pings are answered by Cloudflare's auto-response without waking the object.
  - Presence goes out at most once a second (one alarm) and only when the list changed. A newcomer gets the list immediately.
- `public/app.js`
  - Reconnects wait a random 0.5x to 1.5x of the backoff, so a deploy doesn't bring everyone back in the same second.
  - Live refreshes wait 250 ms plus up to 750 ms at random, so one "changed" event doesn't send every open app to D1 at once.

## Load test (local workerd via wrangler dev, `scripts/load-test-hub/`)
| People connecting at once | Old: presence msgs / connect time / broadcast | New: presence msgs / connect time / broadcast |
|---|---|---|
| 200 | 20,100 / 0.35 s / 48 ms | 400 / 0.2 s / 73 ms |
| 1,000 | 277,000+ (still sending) / 25 s / 878 of 1,000 reached in 20 s, pings timed out | 2,000 / 1.0 s / 124 ms, pings 126 ms |
| 3,000 | not run | 6,000 / 5.5 s / 178 ms, pings 415 ms |

Local numbers on a laptop, not production, but the old version's failure mode (quadratic fan-out) is the same anywhere.

## Still open, roughly in order
1. **Billing alerts** in the Cloudflare dashboard. There is no hard spend cap. AI costs already have caps (`INTERVIEW_BUDGET_USD`, daily AI and recording limits).
2. **One Hub for everyone** is fine to a few thousand open apps at once. Past that, split it, for example one Hub per hunt plus a small one for presence. `notify` targets members, not hunts, so this is a real redesign; worth doing only when it's close.
3. **D1** is one database handling one query at a time. Rate limiting writes to it, but only on actions like sign-in, apply, share and invite, not page loads, so it's fine for now. If reads get heavy: D1 read replication (Sessions API) and caching public pages. Member pages depend on who's looking, so they can't simply be cached.
