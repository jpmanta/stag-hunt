# Stag Hunt

The code behind [staghunts.com](https://staghunts.com): investors share the startup deals they find, each decides alone, and each invests directly. Joining and sharing deals are free, it never handles money, and every call is locked before the outcome is known.

The code is open so anyone can read the rules and check that the site follows them.

## The rules the code keeps

1. You see others' calls on a deal only after making your own.
2. A call cannot be changed once made.
3. Every deal has one person who vouches for the founders and handles introductions.
4. Stag Hunt never holds, pools or moves money. Investors invest directly.
5. No fees on deals, and none from companies.
6. A deal is visible only to the hunts it was shared with.
7. Only you can share your own record or checks.
8. Stag Hunt suggests and never decides.
9. No deal is ever shown publicly or advertised.

The full design is in [ARCHITECTURE.md](ARCHITECTURE.md).

## What is here

| Path | What it is |
| --- | --- |
| `src/index.js` | The whole API, the access rules, emails and scheduled jobs |
| `src/hub.js` | Live updates (a Cloudflare Durable Object) |
| `public/` | The site and the members' app, plain HTML, CSS and JavaScript with no build step |
| `migrations/` | The database, one numbered file per change |
| `scripts/` | Tools run by hand: the AI interviewer setup, a record checker anyone can run (`verify-record.mjs`), made-up members for local tests, a live-updates load test |
| `docs/` | Notes kept for reference: how the site holds up under a traffic spike (Dec 5, 2026), and a cave-painting illustration |
| `mastra-core/` | An earlier Mastra project with Stag Hunt's agents and workflows. The site has not used it since Dec 7, 2026, when drafting moved straight to Claude |

It runs as one Cloudflare Worker with a D1 (SQLite) database.

## Where things live

| What | Where |
| --- | --- |
| Public pages | `public/index.html`, `public/login.html` and one folder per page (`apply`, `contact`, `pricing`, `terms`, `privacy`, `pitch`, `call`, `track`, `growth`, `learn` and its chapters) |
| Members' app | `public/app.html` and `public/app.js` |
| Styles | `style.css` (the palette in one `:root` block at the top, then the app and shared parts), `home.css` (public pages), `polish.css` (motion), `a11y.css` (Reading help themes). Each file starts with a contents list. The homepage keeps its own styles in two labeled blocks in its head |
| Icons | Drawn inline in the pages. Decorative ones carry `aria-hidden="true" focusable="false"`; ones that mean something carry `role="img"` and a label. The mark is one fixed drawing, the same on every page; `src/pages.test.js` fails if it drifts |
| Scripts | Each file in `public/` starts with a comment saying what it does. `a11y.js` (Reading help) is on every page and loads `i18n.js` on public pages |
| Translation | `public/i18n.js` and the globe picker in `a11y.js`; the server side is `/api/translate` in `src/index.js`. Anything marked `translate="no"` stays in English |
| Read aloud | `a11y.js` reads only real text in the page. Keep words out of SVGs and out of text built by scripts |
| Voices | `/api/voices` and `/api/voice` in `src/index.js` |
| Scheduled jobs | `wrangler.jsonc` (`triggers.crons`) and `scheduled` in `src/index.js`: Monday digest, monthly backup, nightly ledger seal and follow-ups |
| Secrets | Set with `wrangler secret put`, never in files: `ANTHROPIC_API_KEY`, `AUTH_SECRET`, `ELEVENLABS_API_KEY` (interviewer), `ELEVENLABS_KEY` (read aloud), `GOOGLE_CLIENT_SECRET`, `JONATHAN_VOICE_ID`, `NOTICE_KEY`, `REVIEW_CODE`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `TURNSTILE_SECRET`. Plain settings are in `wrangler.jsonc` |
| Versions | Every page loads a file with the same `?v=` number. Change a file, raise its number on every page; the test checks this |

### Which page loads which script

| Script | Loaded by |
| --- | --- |
| `public/a11y.js` | 19 of 20 pages |
| `public/app.js` | `/app` |
| `public/call/call.js` | `/call/` |
| `public/group-hunt.js` | `/learn/the-group/` |
| `public/home.js` | `/learn/the-game/`, `/learn/the-proof/`, `/learn/why-groups-settle/` |
| `public/passkey.js` | `/app`, `/login` |
| `public/pitch/pitch.js` | `/pitch/` |
| `public/polish.js` | 17 of 20 pages |
| `public/pricing/hunt.js` | `/pricing/` |
| `public/quotes.js` | 11 of 20 pages |
| `public/recorder.js` | `/app`, `/pitch/` |
| `public/season-earth.js` | `/apply/`, `/learn/how-it-works/`, `/learn/the-game/`, `/learn/the-group/`, `/learn/the-group/rules/`, `/learn/the-proof/`, `/learn/why-groups-settle/` |
| `public/season-mini.js` | `/apply/`, `/learn/how-it-works/`, `/learn/the-game/`, `/learn/the-group/`, `/learn/the-group/rules/`, `/learn/the-proof/`, `/learn/why-groups-settle/` |
| `public/track/track.js` | `/track/` |
| `public/webauthn.js` | `/app`, `/login` |
| `public/i18n.js` | loaded by `a11y.js` on the public pages |
| `public/rec-worklet.js` | loaded by `recorder.js` |

`public/webauthn.js` is a copy of the library `@simplewebauthn/browser` 13.3.0, for passkey (Face ID / Touch ID) sign-in. Copyright (c) 2020 Matthew Miller, MIT License.

## What is not here

Members' data, deals, recordings and backups live only in the private database. No keys or passwords are in this repository or its history.

## Run it yourself

```bash
npm install
npx wrangler d1 migrations apply staghunt-auth --local
npx wrangler dev
```

To run your own copy on Cloudflare, put your own database id, domain and sender address in `wrangler.jsonc`, then set the secrets `AUTH_SECRET` and `GOOGLE_CLIENT_SECRET` with `npx wrangler secret put`. Face ID sign-in is tied to a domain, so change the domain in `src/index.js` too.

## Found a security problem?

Please report it privately through the [contact form](https://staghunts.com/contact/) before posting it anywhere.

## License

MIT. Use it, copy it, change it. See [LICENSE](LICENSE).

One exception: the videos in `public/learn/how-it-works/` and `public/video/` (`*.mp4`: the How it works videos, the investor walkthrough and the two explainers) are narrated in Jonathan Manta's voice. They are not under the MIT license. All rights reserved.

Stag Hunt is not a fund, a broker or investment advice.
