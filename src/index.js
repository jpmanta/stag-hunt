// Stag Hunt: a new way to invest, on Cloudflare Workers + D1 + Durable Objects + Email Service.
export { Hub } from "./hub.js";
import { makePass, readPass } from "./founder-pass.js";
import { seasonOf, nextSeason } from "./season.js";
import { generateRegistrationOptions, verifyRegistrationResponse, generateAuthenticationOptions, verifyAuthenticationResponse } from "@simplewebauthn/server";
import { isoBase64URL } from "@simplewebauthn/server/helpers";
import { videoPart } from "./video-part.js";
import { withCache } from "./asset-cache.js";
import { movedTo } from "./moved.js";
import { INVESTING, sealBody, sealedChanges, answerProblem, FIELD_LABELS, companyEmailProblem, countsToward, countsSql, COMPANY_ANSWERS, investedAsProblem, bothChecks,
  PROOF_TYPES, PROOF_MAX_BYTES, PROOF_KEEP, COMPANY_ASK_KEEP } from "./trust.js";
import { rate, NEW_UNDER, GOOD, GOOD_SQL } from "./rating.js";
import { play, headToHead, stagOrder, RANK_AT, isStag, AMOUNTS, streaks, goalFor, seasonStart } from "./game.js";
import { league } from "./league.js";
import { paymentStats } from "./payments.js";
import { DATA_TIERS, createDataCheckout, dataLockEvent, tierPrice } from "./data-lock.js";
import { withRunway } from "./runway.js";
import { checkSlug, slugify, checkWebhook, firmPayload, postToWebhook, SAMPLE_APP, cleanDealTypes, interviewVars, priorSummary, againOpener, firmLimit, monthStart, reopensOn, isFull } from "./firms.js";
import { CALL_MINUTES, GCAL_SCOPE, CALENDAR_NAME, checkSlots, checkPick, openSlots, when, validZone, eventBody, meetLink, encryptToken, decryptToken } from "./founder-calls.js";

const RP_ID = "staghunts.com";
const RP_ORIGIN = "https://staghunts.com";
const dealLink = (id) => `${RP_ORIGIN}/app#/deals/${id}`;

const CODE_TTL = 10 * 60;
const RESEND_AFTER = 60;
const MAX_ATTEMPTS = 5;
const REVIEW_WRONG_PER_DAY = 20;   // a million possible codes at 20 a day is over a century of guessing
const WRONG_PER_DAY = 20;          // wrong codes per address per day, however many codes are requested
const CODES_PER_HOUR = 8;          // sign-in emails per address per hour
const DEALS_PER_DAY = 10;          // deals one account can share in a day (each one emails the hunt)
const INVITES_PER_DAY = 50;        // hunt invites one account can send in a day
const SESSION_TTL = 365 * 24 * 3600;
const IP_LIMIT = 10;
const COOKIE = "sh_session";
const STATUSES = ["reviewing", "founder_call", "invested", "passed", "exited", "dead"];
// "Reg CF" is no longer offered (Reg CF raises must go through a registered funding portal; lawyer question).
// Deals that already say "Reg CF" keep it when edited (OLD_ROUND_TYPES).
const ROUND_TYPES = ["SAFE", "Convertible note", "Priced round", "Private equity", "Real estate", "Private credit", "Other"];
// Only startup rounds must answer the stage and founder questions.
const STARTUP_ROUNDS = ["SAFE", "Convertible note", "Priced round"];
// Data collection: fixed lists, so deals and calls can be counted. Keys are stored; labels are shown.
const SECTORS = { ai: "AI and software", fintech: "Fintech", health: "Health and bio", climate: "Climate and energy", hardware: "Hardware and robotics",
  defense: "Defense and security", consumer: "Consumer", commerce: "Commerce and marketplaces", education: "Education", industrial: "Industrial and logistics",
  real_estate: "Real estate", media: "Media and gaming", other: "Other" };
const STAGES = { idea: "Idea", pre_seed: "Pre-seed", seed: "Seed", series_a: "Series A", later: "Later" };
const REGIONS = { us_northeast: "US Northeast", us_west: "US West", us_south: "US South", us_midwest: "US Midwest", canada: "Canada",
  latam: "Latin America", europe: "Europe", africa: "Africa", asia: "Asia", oceania: "Oceania" };
const PASS_REASONS = { team: "Team", market: "Market", price: "Price", timing: "Timing", not_my_area: "Not my area" };
const INVESTOR_TYPES = { angel: "Angel", scout: "Scout", vc: "VC", operator: "Operator who invests", family_office: "Family office", other: "Other" };
const OLD_ROUND_TYPES = ["Reg CF"];
const REVENUE_BANDS = { none: "No revenue yet", under_10k: "Under $10K a month", "10k_100k": "$10K to $100K a month", over_100k: "Over $100K a month" };

// Sent with every page and API answer: HTTPS only, no framing by other sites, no MIME guessing,
// no full URLs leaked to other sites, and only this site may use the microphone.
// Scripts may come only from this site (and its own inline scripts), the ElevenLabs voice client on jsDelivr
// (apply page), Cloudflare's sign-up check and PostHog analytics (public pages; served through /hearth, see statsProxy). blob: and wasm let the voice client run its audio worklets.
const SCRIPT_SRC = "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob: https://cdn.jsdelivr.net https://challenges.cloudflare.com https://static.cloudflareinsights.com https://us-assets.i.posthog.com";
const SECURITY_HEADERS = [
  ["Strict-Transport-Security", "max-age=31536000; includeSubDomains"],
  ["X-Content-Type-Options", "nosniff"],
  ["Referrer-Policy", "strict-origin-when-cross-origin"],
  ["X-Frame-Options", "SAMEORIGIN"],
  ["Content-Security-Policy", `frame-ancestors 'self'; base-uri 'self'; object-src 'none'; ${SCRIPT_SRC}`],
  ["Permissions-Policy", "microphone=(self), camera=(), geolocation=(), payment=(), usb=()"],
];

// Sites that may show the apply page inside their own pages (a firm link embedded on the firm's site).
const EMBED_ORIGINS = ["https://specificknowledgeventures.com", "https://www.specificknowledgeventures.com"];

// Sanctions. Visitors from places under broad US sanctions,
// plus Russia and Belarus, get a short notice instead of the site. Countries are ISO codes from Cloudflare;
// regions are the occupied parts of Ukraine that US sanctions cover (Crimea, Sevastopol, Donetsk, Luhansk).
const BLOCKED_COUNTRIES = new Set(["CU", "IR", "KP", "SY", "RU", "BY"]);
const BLOCKED_REGIONS = new Set(["UA-43", "UA-40", "UA-14", "UA-09"]);
function sanctioned(request) {
  const cf = request.cf || {};
  const c = String(cf.country || "").toUpperCase();
  return BLOCKED_COUNTRIES.has(c) || BLOCKED_REGIONS.has(c + "-" + String(cf.regionCode || "").toUpperCase());
}

export default {
  async fetch(request, env, ctx) {
    if (sanctioned(request)) {
      const out = new Response("Stag Hunt is not available in your country or region, because of sanctions laws.", { status: 451, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
      for (const [k, v] of SECURITY_HEADERS) out.headers.set(k, v);
      return out;
    }
    const res = await handle(request, env, ctx);
    if (res.status === 101 || res.webSocket) return res;   // live-update sockets pass through untouched
    const out = new Response(res.body, res);
    for (const [k, v] of SECURITY_HEADERS) out.headers.set(k, v);
    // The apply page may be shown inside a firm's own site, so founders pitch (out loud too)
    // without leaving it. Only the sites listed in EMBED_ORIGINS, and only the apply page.
    if (/^\/apply\/?$/.test(new URL(request.url).pathname)) {
      out.headers.delete("X-Frame-Options");
      out.headers.set("Content-Security-Policy", `frame-ancestors 'self' ${EMBED_ORIGINS.join(" ")}; base-uri 'self'; object-src 'none'; ${SCRIPT_SRC}`);
    }
    return out;
  },

  // Scheduled jobs: every run cleans up; Mondays the weekly digest; the 1st the monthly backup; nightly the ledger seal, old join requests and follow-up emails.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(cleanup(env));
    if (event.cron === "7 13 * * 1") ctx.waitUntil(sendWeeklyDigest(env));
    if (event.cron === "17 14 1 * *") ctx.waitUntil(sendMonthlyBackup(env));
    if (event.cron === "23 4 * * *") { ctx.waitUntil(sealLedger(env)); ctx.waitUntil(letInWaiting(env)); ctx.waitUntil(askOutcomes(env)); ctx.waitUntil(askAfterCalls(env)); }
  },
};

async function handle(request, env, ctx) {
  const url = new URL(request.url);
  if (url.hostname === "www.staghunts.com") {
    url.hostname = "staghunts.com";
    return Response.redirect(url.toString(), 301);
  }
  if (url.pathname.startsWith(STATS_PATH + "/")) return statsProxy(request, url);
  if (url.pathname === "/.well-known/apple-app-site-association") return appleSiteFile(env);
  if (url.pathname === "/.well-known/assetlinks.json") return androidSiteFile(env);
  if (!url.pathname.startsWith("/api/")) {
    // An old address that moved goes straight to its new page (see moved.js).
    // A firm's own apply link opens the founder form with the firm named on it (see firms.js).
    const fl = url.pathname.match(/^\/f\/([a-z0-9-]{1,40})\/?$/);
    if (fl) return Response.redirect(`${url.origin}/apply/?firm=${fl[1]}`, 302);
    const moved = movedTo(url.pathname);
    if (moved) return Response.redirect(new URL(moved, url.origin).toString(), 301);
    // A video asked for in parts (Safari and every iPhone do) needs a "206" answer the file store does not give.
    if (/\.(mp4|webm)$/.test(url.pathname) && request.headers.has("range")) return withCache(await videoPart(request, env), url.pathname);
    // Browsers and search engines ask for this by name; the pages themselves carry their own icon.
    if (url.pathname === "/favicon.ico") return withCache(await env.ASSETS.fetch(new URL("/icon-192.png", url.origin)), "/icon-192.png");
    const res = await env.ASSETS.fetch(request);
    // Count visits to public pages (countVisit, below); never blocks the page.
    if (request.method === "GET" && res.status === 200 && TRANSLATABLE.test(url.pathname)) ctx.waitUntil(countVisit(request, env, url));
    return withCache(res, url.pathname);
  }

  try {
    if (request.method !== "GET" && !sameOrigin(request, url)) return json({ error: "bad_origin" }, 403);
    return await route(request, env, ctx, url);
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.code, message: err.message }, err.status);
    console.error("api error", err && err.stack || err);
    return json({ error: "server_error", message: "Something went wrong." }, 500);
  }
}

// Tells iPhones the Stag Hunt app may use this site's Face ID sign-in and open its email login links.
// Needs APPLE_TEAM_ID in wrangler.jsonc (from developer.apple.com); until then there is nothing to serve.
function appleSiteFile(env) {
  if (!env.APPLE_TEAM_ID) return new Response("Not found", { status: 404 });
  const app = `${env.APPLE_TEAM_ID}.${env.APPLE_BUNDLE_ID || "com.staghunts.app"}`;
  return json({
    webcredentials: { apps: [app] },
    applinks: { details: [{ appIDs: [app], components: [{ "/": "/api/auth/link*" }] }] },
  });
}

// Tells Android the Stag Hunt app is this site, so it opens full screen with no browser bar.
// ANDROID_CERT_SHA256 in wrangler.jsonc lists the app's signing fingerprints, comma separated.
function androidSiteFile(env) {
  const prints = (env.ANDROID_CERT_SHA256 || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!prints.length) return new Response("Not found", { status: 404 });
  return json([{
    relation: ["delegate_permission/common.handle_all_urls"],
    target: { namespace: "android_app", package_name: env.ANDROID_PACKAGE || "com.staghunts.app", sha256_cert_fingerprints: prints },
  }]);
}

class HttpError extends Error {
  constructor(status, code, message) { super(message || code); this.status = status; this.code = code; }
}
const bad = (msg, code = "invalid") => { throw new HttpError(400, code, msg); };
const clientIp = (request) => request.headers.get("CF-Connecting-IP") || "unknown";

// Router

async function route(request, env, ctx, url) {
  const m = request.method;
  const p = url.pathname;
  let mt;

  // Public
  if (m === "POST" && p === "/api/auth/request") { if (Math.random() < 0.05) ctx.waitUntil(cleanup(env)); return requestCode(request, env); }
  if (m === "POST" && p === "/api/auth/verify") return verifyCode(request, env);
  if (m === "GET" && p === "/api/auth/link") return linkPage(url);
  if (m === "POST" && p === "/api/auth/link") return verifyLink(request, env);
  if (m === "GET" && p === "/api/auth/config") return json({ google: !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) });
  if (m === "GET" && p === "/api/auth/google") return googleStart(env);
  if (m === "GET" && p === "/api/auth/google/callback") return getCookie(request, "sh_gc") ? calendarCallback(request, env, url) : googleCallback(request, env, url);
  // A founder's private link to pick a call time. The token is the only key.
  if ((mt = p.match(/^\/api\/call\/([A-Za-z0-9_-]{43})(?:\/(pick|other|cancel))?$/))) {
    if (m === "GET" && !mt[2]) return getFounderCall(env, mt[1]);
    if (m === "POST" && mt[2]) return founderCallAction(request, env, mt[1], mt[2]);
  }
  // A founder's link to confirm a member invested. The token is the only key.
  if ((mt = p.match(/^\/api\/verify\/([A-Za-z0-9_-]{43})$/))) {
    if (m === "GET") return getVerifyRequest(env, mt[1]);
    if (m === "POST") return answerVerifyRequest(request, env, mt[1]);
  }
  if (m === "POST" && p === "/api/passkey/login/options") return passkeyLoginOptions(env);
  if (m === "POST" && p === "/api/passkey/login/verify") return passkeyLoginVerify(request, env);
  if (m === "POST" && p === "/api/auth/logout") return logout(request, env);
  if (m === "POST" && p === "/api/contact") return contactUs(request, env);
  if (m === "POST" && p === "/api/report") return reportProblem(request, env);
  if (m === "GET" && p === "/api/help-call") return json({ available: await helpCallAvailable(env, await currentUser(request, env)) });
  if (m === "POST" && p === "/api/help-call") return startHelpCall(request, env, ctx);
  if (m === "POST" && (mt = p.match(/^\/api\/help-call\/([0-9a-f-]{36})\/finish$/))) return finishHelpCall(request, env, mt[1]);
  if (m === "GET" && p === "/api/data-progress") return dataProgress(env);
  if (m === "POST" && p === "/api/data-interest") return dataInterest(request, env);
  if (m === "POST" && p === "/api/data-checkout") return dataCheckout(request, env, url);
  if (m === "POST" && p === "/api/stripe/webhook") return stripeWebhook(request, env);
  // Stag Hunt Weekly has ended. The links in emails already sent still get an answer.
  if (m === "GET" && p === "/api/newsletter/confirm") return Response.redirect(`${RP_ORIGIN}/pricing/#data`, 302);
  if ((m === "GET" || m === "POST") && p === "/api/newsletter/unsubscribe") return newsletterUnsubscribe(env, url, m);
  if (m === "POST" && p === "/api/founder/code") return founderCode(request, env);
  if (m === "POST" && p === "/api/founder/verify") return founderVerify(request, env);
  if (m === "GET" && p === "/api/founder/apps") return founderApps(request, env);
  if (m === "GET" && (mt = p.match(/^\/api\/founder\/apps\/([0-9a-f-]{36})\/full$/))) return founderAppFull(request, env, mt[1]);
  if (m === "POST" && (mt = p.match(/^\/api\/founder\/apps\/([0-9a-f-]{36})\/note$/))) return founderNote(request, env, mt[1]);
  if (m === "POST" && (mt = p.match(/^\/api\/founder\/apps\/([0-9a-f-]{36})\/update$/))) return founderUpdate(request, env, mt[1], ctx);
  if (m === "POST" && (mt = p.match(/^\/api\/founder\/apps\/([0-9a-f-]{36})$/))) return founderEditApp(request, env, mt[1]);
  if (m === "POST" && (mt = p.match(/^\/api\/founder\/apps\/([0-9a-f-]{36})\/withdraw$/))) return founderWithdraw(request, env, mt[1]);
  if (m === "POST" && (mt = p.match(/^\/api\/founder\/apps\/([0-9a-f-]{36})\/cofounders$/))) return addCofounder(request, env, mt[1]);
  if (m === "POST" && (mt = p.match(/^\/api\/founder\/apps\/([0-9a-f-]{36})\/cofounders\/remove$/))) return removeCofounder(request, env, mt[1]);
  if (m === "POST" && p === "/api/apply") return applyFounder(request, env, ctx);
  if (m === "GET" && (mt = p.match(/^\/api\/firm-link\/([a-z0-9-]{1,40})$/))) return publicFirmLink(env, mt[1]);
  if (m === "GET" && p === "/api/ledger/fingerprints") return ledgerFingerprints(env);
  if (m === "GET" && p === "/api/paper/record") return paperRecord(request, env);
  if (m === "OPTIONS" && p === "/api/paper/record") return new Response(null, { status: 204, headers: paperCors(request) });
  if (m === "GET" && p === "/api/voices") return listVoices(env);
  if (m === "POST" && p === "/api/voice") return speak(request, env, url);
  if (m === "POST" && p === "/api/translate") return translatePage(request, env, url);
  if (m === "GET" && (mt = p.match(/^\/api\/captions(\/(?:video|learn\/how-it-works)\/[a-z0-9-]{1,60}\.vtt)$/))) return translateCaptions(request, env, ctx, url, mt[1]);
  if ((mt = p.match(/^\/api\/pitch\/([A-Za-z0-9_-]{40,60})(?:\/(start|done|seg\/(\d{1,3})))?$/))) {
    if (m === "GET" && !mt[2]) return getPitch(env, mt[1]);
    if (m === "POST" && mt[2] === "start") return startPitch(request, env, mt[1]);
    if (m === "POST" && mt[2] === "done") return finishPitch(env, ctx, mt[1]);
    if (m === "POST" && mt[3] != null) return addPitchSegment(request, env, mt[1], Number(mt[3]));
  }
  if (m === "GET" && p === "/api/interview") {
    const available = await interviewAvailable(env);
    if (!available && env.ELEVENLABS_API_KEY && env.INTERVIEW_AGENT_ID) ctx.waitUntil(interviewAlert(env, "budget"));
    return json({ available });
  }
  if (m === "POST" && p === "/api/interview") return startInterview(request, env, ctx);
  if (m === "POST" && (mt = p.match(/^\/api\/interview\/([0-9a-f-]{36})\/failed$/))) return interviewFailed(env, ctx, mt[1]);
  if (m === "POST" && (mt = p.match(/^\/api\/interview\/([0-9a-f-]{36})\/finish$/))) return finishInterview(request, env, mt[1]);
  if (m === "GET" && p === "/api/me") {
    const user = await currentUser(request, env);
    if (!user) return json({ user: null }, 401);
    return json({ user: publicUser(user) });
  }
  // "Am I signed in?", asked by every public page to pick between "Member sign in" and "Open Stag Hunt".
  // It always answers 200, so a visitor who isn't signed in gets no failed request in their browser.
  if (m === "GET" && p === "/api/signed-in") return json({ in: !!(await currentUser(request, env)) });

  // Your record, read with a personal key instead of a sign-in (for Excel, Google Sheets, scripts)
  if (m === "GET" && (p === "/api/me/history" || p === "/api/me/history.csv")) {
    const key = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "") || url.searchParams.get("key");
    if (key) return myHistory(env, await keyUser(env, key), p.endsWith(".csv") ? "csv" : "json");
  }

  // The deals you can see, read with your personal key (for your own tools and assistants). Header only, so the key
  // never lands in a link or a log. Same rules as the signed-in list: your hunts, your check size, others' calls hidden
  // until you make yours.
  if (m === "GET" && p === "/api/me/deals") {
    const key = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (key) return listDeals(env, await withHunts(env, await keyUser(env, key)));
  }

  // Members only from here
  const me = await currentUser(request, env);
  if (!me) throw new HttpError(401, "signed_out", "Please sign in.");
  await withHunts(env, me);

  if (me.role === "observer" && m === "POST" && !/^\/api\/(me(\/(photo|notifications|terms|statement|basics))?|passkey\/register\/(options|verify)|passkeys\/[^/]+\/delete|auth\/logout|me\/(delete|test-email|api-key(\/delete)?)|report|members\/[0-9a-z-]{8,40}\/(block|unblock))$/.test(p))
    throw new HttpError(403, "observer", "Observers can read but not post.");
  if (m === "POST" && p === "/api/me/view") {
    if (!me.is_admin) throw new HttpError(403, "forbidden", "Admins only.");
    const as = (await readJson(request)).as === "member" ? "member" : "admin";
    return json({ ok: true, view: as }, 200, { "Set-Cookie": viewCookie(as) });
  }
  if (m === "GET" && p === "/api/ws") return connectWs(request, env, me);
  if (m === "POST" && p === "/api/me") return updateMe(request, env, me);
  if (m === "POST" && p === "/api/me/terms") { await env.DB.prepare("UPDATE users SET terms_accepted_at = ? WHERE id = ?").bind(now(), me.id).run(); return json({ ok: true }); }
  if (m === "GET" && p === "/api/statement") return json(STATEMENT);
  // The app's Data page asks whether you've paid your first month of Data (matched by your sign-in email).
  // Data isn't open yet, so this only says what you paid for; there is no real Data to serve.
  if (m === "GET" && p === "/api/data/me") {
    const r = await env.DB.prepare("SELECT tier, created_at, livemode FROM data_locks WHERE lower(email) = ? AND refunded_at IS NULL ORDER BY livemode DESC, created_at DESC LIMIT 1")
      .bind(String(me.email || "").toLowerCase()).first();
    return json({ open: false, lock: r ? { tier: r.tier, tier_name: DATA_TIERS[r.tier] ? DATA_TIERS[r.tier].name : r.tier, price: tierPrice(r.tier), paid_at: r.created_at, test: !r.livemode } : null });
  }
  if (m === "POST" && p === "/api/me/statement") { if (me.demo) bad("The App Review account is a demo and makes no investor statement."); return makeStatement(request, env, me); }
  if (m === "POST" && p === "/api/me/basics") return saveBasics(request, env, me);
  if (m === "POST" && p === "/api/me/notifications") return updateNotifications(request, env, me);
  if (m === "POST" && p === "/api/me/test-email") return sendTestEmails(env, me, !!(await request.json().catch(() => ({}))).sample);
  if (m === "GET" && p === "/api/me/history") return myHistory(env, me);
  if (m === "GET" && p === "/api/me/api-key") return json({ key: await env.DB.prepare("SELECT last4, created_at, last_used_at FROM api_keys WHERE user_id = ?").bind(me.id).first() });
  if (m === "POST" && p === "/api/me/api-key") return makeApiKey(env, me);
  if (m === "GET" && p === "/api/me/ledger") return myLedger(env, me);
  // Track records are for signed-in members only: the private link anyone could open is switched off.
  // The record-link addresses are off too; the record_link column is kept.
  if (m === "GET" && p === "/api/me/firm") return getMyFirm(env, me);
  if (m === "POST" && p === "/api/me/firm") { if (me.demo) bad("The App Review account is a demo."); return saveMyFirm(request, env, me); }
  if (m === "POST" && p === "/api/me/firm/test") return testMyFirm(env, me);
  if (m === "POST" && p === "/api/me/firm/delete") { await env.DB.prepare("DELETE FROM firm_links WHERE user_id = ?").bind(me.id).run(); return json({ ok: true }); }
  if (m === "POST" && p === "/api/me/api-key/delete") { await env.DB.prepare("DELETE FROM api_keys WHERE user_id = ?").bind(me.id).run(); return json({ ok: true }); }
  if (m === "GET" && p === "/api/me/history.csv") return myHistory(env, me, "csv");
  if (m === "POST" && p === "/api/me/delete") return deleteAccount(env, me);
  if (m === "GET" && p === "/api/passkeys") return listPasskeys(env, me);
  if (m === "POST" && p === "/api/passkey/register/options") return passkeyRegisterOptions(env, me);
  if (m === "POST" && p === "/api/passkey/register/verify") return passkeyRegisterVerify(request, env, me);
  if (m === "POST" && (mt = p.match(/^\/api\/passkeys\/([A-Za-z0-9_-]{8,512})\/delete$/))) return deletePasskey(env, me, mt[1]);
  if (m === "GET" && p === "/api/overview") return overview(env, me);
  if (m === "GET" && p === "/api/members") return listMembers(env, me);
  if (m === "GET" && p === "/api/game") return gameBoard(env, me);
  if (m === "GET" && (mt = p.match(/^\/api\/members\/([0-9a-z-]{8,40})$/))) return getMember(env, mt[1], me);
  if (m === "GET" && (mt = p.match(/^\/api\/photo\/([0-9a-z-]{8,40})$/))) return getPhoto(env, mt[1], me);
  if (m === "POST" && p === "/api/me/photo") return updatePhoto(request, env, me);
  if (m === "POST" && p === "/api/report") return report(request, env, me);
  if (m === "POST" && (mt = p.match(/^\/api\/members\/([0-9a-z-]{8,40})\/(block|unblock)$/))) return blockMember(env, me, mt[1], mt[2] === "block");
  if (m === "GET" && p === "/api/deals") return listDeals(env, me);
  if (m === "POST" && p === "/api/deals") return createDeal(request, env, me, ctx);
  if (m === "POST" && p === "/api/rec") return startRecording(request, env, me);
  if (m === "GET" && p === "/api/rec/links") return listPitchLinks(env, me);
  if (m === "POST" && p === "/api/rec/links") return createPitchLink(request, env, me);
  if (m === "POST" && (mt = p.match(/^\/api\/rec\/([0-9a-f-]{36})\/seg\/(\d{1,3})$/))) return addSegment(request, env, me, mt[1], Number(mt[2]));
  if (m === "POST" && (mt = p.match(/^\/api\/rec\/([0-9a-f-]{36})\/draft$/))) return draftFromRecording(env, me, mt[1]);
  if (m === "POST" && (mt = p.match(/^\/api\/rec\/([0-9a-f-]{36})\/delete$/))) return deleteRecording(env, me, mt[1]);
  if (m === "POST" && (mt = p.match(/^\/api\/rec\/([0-9a-f-]{36})\/fill$/))) return fillFromRecording(env, me, mt[1]);
  // Deals only for cleared accounts (I16). Whoever brought a deal always sees their own.
  if ((mt = p.match(/^\/api\/deals\/([0-9a-f-]{36})(\/|$)/))) {
    const d = await env.DB.prepare(`SELECT d.id, d.poster_id, d.home_hunt, ${REPORTED_SQL} AS reported FROM deals d WHERE d.id = ?`).bind(mt[1]).first();
    if (!cleared(me) && (!d || d.poster_id !== me.id)) notCleared(me);
    if (d && !inHunt(me, d)) throw new HttpError(404, "not_found", "Deal not found.");   // a deal outside your hunts doesn't exist to you (I6)
  }
  if (/^\/api\/(inbound|export\.csv)/.test(p) && !cleared(me)) notCleared(me);
  if ((mt = p.match(/^\/api\/deals\/([0-9a-f-]{36})$/))) {
    if (m === "GET") return getDeal(env, me, mt[1]);
    if (m === "POST") return updateDeal(request, env, me, mt[1]);
  }
  if (m === "POST" && (mt = p.match(/^\/api\/deals\/([0-9a-f-]{36})\/score$/))) return scoreDeal(request, env, me, mt[1]);
  if (m === "POST" && (mt = p.match(/^\/api\/deals\/([0-9a-f-]{36})\/invest$/))) return investDeal(request, env, me, mt[1]);
  if (m === "POST" && (mt = p.match(/^\/api\/deals\/([0-9a-f-]{36})\/after-yes$/))) return afterYes(request, env, me, mt[1]);
  if (m === "POST" && (mt = p.match(/^\/api\/deals\/([0-9a-f-]{36})\/intro$/))) return requestIntro(request, env, me, mt[1]);
  if (m === "POST" && (mt = p.match(/^\/api\/deals\/([0-9a-f-]{36})\/intro\/([0-9a-zA-Z-]{8,40})\/answer$/))) return answerIntro(request, env, me, mt[1], mt[2]);
  if (m === "POST" && (mt = p.match(/^\/api\/deals\/([0-9a-f-]{36})\/invest\/delete$/))) return deleteInvestment(env, me, mt[1]);
  if (m === "POST" && (mt = p.match(/^\/api\/deals\/([0-9a-f-]{36})\/pledge$/))) return pledgeDeal(request, env, me, mt[1], ctx);
  if (m === "POST" && (mt = p.match(/^\/api\/deals\/([0-9a-f-]{36})\/pledge\/withdraw$/))) return withdrawPledge(env, me, mt[1]);
  if (m === "POST" && (mt = p.match(/^\/api\/deals\/([0-9a-f-]{36})\/outcome$/))) return setOutcome(request, env, me, mt[1]);
  if (m === "POST" && (mt = p.match(/^\/api\/deals\/([0-9a-f-]{36})\/verify$/))) return verifyDeal(request, env, me, mt[1]);
  if (m === "POST" && (mt = p.match(/^\/api\/deals\/([0-9a-f-]{36})\/verify\/proof$/))) return uploadProof(request, env, me, mt[1], url);
  if (m === "POST" && (mt = p.match(/^\/api\/deals\/([0-9a-f-]{36})\/updates$/))) return addUpdate(request, env, me, mt[1]);
  if (m === "POST" && (mt = p.match(/^\/api\/deals\/([0-9a-f-]{36})\/(share|unshare)$/))) return shareDeal(request, env, me, mt[1], mt[2]);
  if (m === "GET" && p === "/api/inbound") return listInbound(env, me);
  if ((mt = p.match(/^\/api\/inbound\/([0-9a-f-]{36})$/)) && m === "GET") return getApplication(env, me, mt[1]);
  if ((mt = p.match(/^\/api\/inbound\/([0-9a-f-]{36})\/interview$/)) && m === "GET") return interviewAudio(env, me, mt[1]);
  if (m === "POST" && (mt = p.match(/^\/api\/inbound\/([0-9a-f-]{36})\/(claim|release)$/))) return claimApplication(env, me, mt[1], mt[2]);
  if (m === "POST" && (mt = p.match(/^\/api\/inbound\/([0-9a-f-]{36})\/call$/))) return offerCall(request, env, me, mt[1]);
  if (m === "POST" && (mt = p.match(/^\/api\/inbound\/([0-9a-f-]{36})\/call\/cancel$/))) return memberCancelCall(env, me, mt[1]);
  if (m === "GET" && p === "/api/hunts") return listHunts(env, me);
  if (m === "POST" && p === "/api/hunts") return createHunt(request, env, me);
  if ((mt = p.match(/^\/api\/hunts\/([0-9a-f-]{36})$/))) {
    if (m === "GET") return getHunt(env, me, mt[1]);
    if (m === "POST") return renameHunt(request, env, me, mt[1]);
  }
  if (m === "POST" && (mt = p.match(/^\/api\/hunts\/([0-9a-f-]{36})\/(invite|uninvite|join|decline|leave)$/))) return huntAction(request, env, me, mt[1], mt[2]);
  if (m === "GET" && p === "/api/export.csv") return exportCsv(env, me);

  // Admin
  if (p.startsWith("/api/admin/")) {
    if (me.role !== "admin") throw new HttpError(403, "forbidden", "Admins only.");
    if (m === "POST" && (mt = p.match(/^\/api\/admin\/members\/([0-9a-f-]{32,36})$/))) return editMember(request, env, me, mt[1]);
    if (m === "POST" && (mt = p.match(/^\/api\/admin\/deals\/([0-9a-f-]{36})\/delete$/))) return deleteDeal(env, mt[1]);
    if (m === "GET" && p === "/api/admin/growth") return growth(env);
    if (m === "GET" && p === "/api/admin/verifications") return adminVerifications(env);
    if (m === "GET" && (mt = p.match(/^\/api\/admin\/verifications\/([0-9a-f-]{36})\/file$/))) return proofFile(env, mt[1]);
    if (m === "POST" && (mt = p.match(/^\/api\/admin\/verifications\/([0-9a-f-]{36})$/))) return decideProof(request, env, me, mt[1]);
    if (m === "GET" && p === "/api/admin/after-yes") return afterYesStats(env);
    if (m === "GET" && p === "/api/admin/calendar/connect") return calendarStart(env);
    if (m === "GET" && p === "/api/admin/price-test") return priceTestResults(env);
    if (m === "GET" && p === "/api/admin/data-locks") return adminDataLocks(env);
    if (m === "GET" && p === "/api/admin/payments") return paymentStats(env, json);
    if (m === "GET" && p === "/api/admin/visits") return visitStats(env);
    if (m === "GET" && p === "/api/admin/firms") return adminFirms(env);
    // A Growth firm's monthly number (0 = no limit); null goes back to the free plan's 25.
    if (m === "POST" && (mt = p.match(/^\/api\/admin\/firms\/([0-9a-z-]{8,40})\/limit$/))) {
      const v = (await readJson(request)).limit;
      const lim = v === null || v === "" ? null : Number(v);
      if (lim !== null && !(Number.isInteger(lim) && lim >= 0 && lim <= 100000)) bad("Give a whole number, 0 for no limit, or leave it empty for the free plan.");
      await env.DB.prepare("UPDATE firm_links SET monthly_limit = ? WHERE user_id = ?").bind(lim, mt[1]).run();
      return json({ ok: true });
    }
    if (m === "POST" && (mt = p.match(/^\/api\/admin\/firms\/([0-9a-z-]{8,40})\/(approve|revoke)$/))) {
      await env.DB.prepare("UPDATE firm_links SET approved_at = ? WHERE user_id = ?").bind(mt[2] === "approve" ? now() : null, mt[1]).run();
      return json({ ok: true });
    }
    if (m === "POST" && (mt = p.match(/^\/api\/admin\/checkins\/([0-9a-f-]{32,36})$/))) { await env.DB.prepare("INSERT OR IGNORE INTO checkins (member_id, done_at) VALUES (?, ?)").bind(mt[1], now()).run(); return json({ ok: true }); }
    if (m === "POST" && (mt = p.match(/^\/api\/admin\/inbound\/([0-9a-f-]{36})\/delete$/))) { await env.DB.batch([env.DB.prepare("DELETE FROM app_founders WHERE application_id = ? AND application_id IN (SELECT id FROM applications WHERE status != 'posted')").bind(mt[1]), env.DB.prepare("DELETE FROM applications WHERE id = ? AND status != 'posted'").bind(mt[1])]); return json({ ok: true }); }
  }
  throw new HttpError(404, "not_found", "Not found.");
}

// Auth

// An admin who has set up Face ID or Touch ID signs in only with it, so getting into the
// admin's inbox or Google account is not enough to get into Stag Hunt. Members keep every way in. An admin
// with no passkey can still use email or Google, so this rule can't lock anyone out before Face ID is set up.
// If every device with the passkey is lost: delete the admin's rows from the passkeys table in the Cloudflare
// dashboard (D1, staghunt-auth), then sign in by email and set Face ID up again.
const PASSKEY_ONLY = "This account signs in with Face ID or Touch ID only. Use the button on a device where it's set up.";
async function passkeyOnly(env, email) {
  if (!email) return false;
  return !!(await env.DB.prepare("SELECT 1 FROM users u JOIN passkeys p ON p.user_id = u.id WHERE u.email = ? AND u.role = 'admin' AND u.status = 'active' LIMIT 1").bind(email).first());
}

// Cloudflare Turnstile: true if the token is good, or if Cloudflare can't be reached (never lock people out over an outage).
async function humanCheck(env, token, ip) {
  if (typeof token !== "string" || !token || token.length > 2048) return false;
  try {
    const form = new FormData();
    form.append("secret", env.TURNSTILE_SECRET); form.append("response", token);
    if (ip && ip !== "unknown") form.append("remoteip", ip);
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
    if (!r.ok) return true;
    return !!(await r.json()).success;
  } catch (e) { console.error("turnstile", e && e.message); return true; }
}

async function requestCode(request, env) {
  const body = await readJson(request);
  const email = normalizeEmail(body.email);
  if (!email) return json({ error: "invalid_email" }, 400);

  const ip = clientIp(request);
  if (!(await allow(env, `ip:${ip}`, IP_LIMIT, 3600))) {
    return json({ error: "rate_limited", message: "Too many requests. Try again later." }, 429);
  }

  // Anyone can make an account. Someone an admin removed gets the same answer but no code.
  if (await env.DB.prepare("SELECT 1 FROM users WHERE email = ? AND status = 'removed'").bind(email).first()) return json({ ok: true });
  if (await passkeyOnly(env, email)) return json({ error: "passkey_only", message: PASSKEY_ONLY }, 403);

  const t = now();
  const existing = await env.DB.prepare("SELECT sent_at FROM login_codes WHERE email = ?").bind(email).first();
  if (existing && t - existing.sent_at < RESEND_AFTER) {
    return json({ error: "too_soon", retry_after: RESEND_AFTER - (t - existing.sent_at) }, 429);
  }

  // Apple's app reviewer can't read email, so their one account takes a fixed code (secret REVIEW_CODE).
  if (env.REVIEW_EMAIL && /^\d{6}$/.test(env.REVIEW_CODE || "") && email === normalizeEmail(env.REVIEW_EMAIL)) {
    await ensureReviewAccount(env, email);
    await env.DB.prepare(
      `INSERT INTO login_codes (email, code_hash, link_hash, expires_at, sent_at, attempts) VALUES (?, ?, '', ?, ?, 0)
       ON CONFLICT(email) DO UPDATE SET code_hash = excluded.code_hash, link_hash = '', expires_at = excluded.expires_at, sent_at = excluded.sent_at, attempts = 0`
    ).bind(email, await sha256(`${env.AUTH_SECRET}:${email}:${env.REVIEW_CODE}`), t + CODE_TTL, t).run();
    return json({ ok: true });
  }

  // A new account needs Cloudflare's bot check (Turnstile) on the sign-in page. Existing members,
  // Google and Face ID skip it. Off until the secret TURNSTILE_SECRET is set; if Cloudflare can't be reached, let them in.
  if (env.TURNSTILE_SECRET && !(await env.DB.prepare("SELECT 1 FROM users WHERE email = ?").bind(email).first())
      && !(await humanCheck(env, body.ts, ip)))
    return json({ error: "bot_check", message: "We couldn't confirm you're a person. Refresh the page and try again." }, 403);

  // One address can't be flooded with sign-in emails, whoever asks and from wherever.
  if (!(await allow(env, `mail:${email}`, CODES_PER_HOUR, 3600)))
    return json({ error: "rate_limited", message: "Too many sign-in emails for this address. Use the newest one, or try again in an hour." }, 429);

  const code = sixDigits();
  const codeHash = await sha256(`${env.AUTH_SECRET}:${email}:${code}`);
  const linkToken = randomToken();
  const linkHash = await sha256(`${env.AUTH_SECRET}:link:${email}:${linkToken}`);
  const link = `https://staghunts.com/api/auth/link?e=${encodeURIComponent(email)}&t=${linkToken}`;
  try {
    await sendLoginMail(env, {
      to: email,
      subject: `${code} is your ${env.APP_NAME} code`,
      text: `Your ${env.APP_NAME} code is ${code}\n\nOr sign in with this link:\n${link}\n\nThe link and code work once, for 10 minutes. Didn't ask for this? You can ignore this email.`,
      html: codeEmailHtml(env.APP_NAME, code, link),
    });
  } catch (err) {
    console.error("email send failed", err && err.message);
    return json({ error: "email_unavailable", message: "We couldn't send the email right now. Please try again shortly." }, 503);
  }
  await env.DB.prepare(
    `INSERT INTO login_codes (email, code_hash, link_hash, expires_at, sent_at, attempts) VALUES (?, ?, ?, ?, ?, 0)
     ON CONFLICT(email) DO UPDATE SET code_hash = excluded.code_hash, link_hash = excluded.link_hash, expires_at = excluded.expires_at, sent_at = excluded.sent_at, attempts = 0`
  ).bind(email, codeHash, linkHash, t + CODE_TTL, t).run();
  return json({ ok: true });
}

async function verifyCode(request, env) {
  const body = await readJson(request);
  const email = normalizeEmail(body.email);
  const code = String(body.code || "").replace(/\D/g, "");
  if (!email || code.length !== 6) return json({ error: "invalid_code", message: "Enter the 6-digit code." }, 400);

  const t = now();
  // One step takes a try and reads the code, so a burst of guesses sent at once can't all get in before the count moves.
  const row = await env.DB.prepare("UPDATE login_codes SET attempts = attempts + 1 WHERE email = ? AND expires_at >= ? AND attempts < ? RETURNING code_hash, attempts")
    .bind(email, t, MAX_ATTEMPTS).first();
  if (!row) {
    return json({ error: "code_expired", message: "That code has expired. Request a new one." }, 400);
  }
  // Asking for a new code must not buy more guesses: wrong tries are capped per day for every address,
  // however many codes are requested. (The reviewer's code never changes, so it has its own count.)
  const review = env.REVIEW_EMAIL && email === normalizeEmail(env.REVIEW_EMAIL);
  const wrongKey = review ? "review-wrong" : `wrong:${email}`, wrongMax = review ? REVIEW_WRONG_PER_DAY : WRONG_PER_DAY;
  const w = await env.DB.prepare("SELECT count, window_start FROM rate_limits WHERE key = ?").bind(wrongKey).first();
  if (w && w.window_start >= t - 86400 && w.count >= wrongMax)
    return json({ error: "code_expired", message: review ? "Too many wrong tries today. Try again tomorrow." : "Too many wrong tries today. Use the link in the email, or try again tomorrow." }, 400);
  const candidate = await sha256(`${env.AUTH_SECRET}:${email}:${code}`);
  if (!timingSafeEqual(candidate, row.code_hash)) {
    await allow(env, wrongKey, wrongMax, 86400);
    const left = MAX_ATTEMPTS - row.attempts;
    return json({ error: "wrong_code", message: left > 0 ? `Wrong code. ${left} tries left.` : "Too many wrong tries. Request a new code." }, 400);
  }

  if (await passkeyOnly(env, email)) return json({ error: "passkey_only", message: PASSKEY_ONLY }, 403);
  const user = await signUp(env, email);
  if (!user) return json({ error: "code_expired", message: "That code has expired. Request a new one." }, 400);
  const s = await newSession(env, user.id, t);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM login_codes WHERE email = ?").bind(email),
    env.DB.prepare("UPDATE users SET last_login = ? WHERE id = ?").bind(t, user.id),
    s.insert,
  ]);
  return json({ ok: true, first_login: !user.last_login, user: publicUser(user) }, 200, { "Set-Cookie": s.cookie });
}

// Opening the email link shows a page that signs in with one POST, so link scanners in
// email apps (which only fetch the page) can't use up the one-time link.
function linkPage(url) {
  const e = String(url.searchParams.get("e") || "").slice(0, 254), t = String(url.searchParams.get("t") || "").slice(0, 100);
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>Signing in · Stag Hunt</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#F7F2E7;color:#2E4A3A;font:16px/1.5 Georgia,serif;text-align:center}
button{margin-top:18px;padding:8px 2px;border:0;border-bottom:1.5px solid #9C7C3C;background:none;color:#2E4A3A;font:italic 500 21px/1.1 Georgia,serif;cursor:pointer}</style></head>
<body><form method="post" action="/api/auth/link"><input type="hidden" name="e" value="${escHtml(e)}"><input type="hidden" name="t" value="${escHtml(t)}">
<p>Signing you in to Stag Hunt…</p><noscript><button type="submit">Sign in</button></noscript></form>
<script>document.forms[0].submit()</script></body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}

async function verifyLink(request, env) {
  const form = await request.formData().catch(() => null);
  const email = normalizeEmail(form && form.get("e"));
  const token = String((form && form.get("t")) || "");
  const go = (to, extra = {}) => new Response(null, { status: 303, headers: { Location: to, "Cache-Control": "no-store", ...extra } });
  // Used or expired: if this browser is already signed in, just carry on
  const fail = async () => go((await currentUser(request, env)) ? "/app" : "/login?expired=1");
  if (!email || token.length < 20) return fail();
  const t = now();
  const row = await env.DB.prepare("SELECT link_hash, expires_at FROM login_codes WHERE email = ?").bind(email).first();
  if (!row || !row.link_hash || row.expires_at < t) return fail();
  if (!timingSafeEqual(await sha256(`${env.AUTH_SECRET}:link:${email}:${token}`), row.link_hash)) return fail();
  if (await passkeyOnly(env, email)) return go("/login?passkey=only");
  const user = await signUp(env, email);
  if (!user) return fail();
  const s = await newSession(env, user.id, t);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM login_codes WHERE email = ?").bind(email),   // one use only
    env.DB.prepare("UPDATE users SET last_login = ? WHERE id = ?").bind(t, user.id),
    s.insert,
  ]);
  return go("/app", { "Set-Cookie": s.cookie });
}

async function logout(request, env) {
  const token = getCookie(request, COOKIE);
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
  return json({ ok: true }, 200, { "Set-Cookie": SIGNED_OUT });
}

// A member deletes their account (Apple 5.1.1(v)): done at once, no email step. Their personal data goes:
// profile, sign-ins, calls, investments, notes, updates, recordings, blocks, invites and hunt places.
// Deals they brought stay for the hunt that relies on them, shown as from "Former member". Two records are
// append only by design and stay, tied to no name or email: the investor statement (I16) and the ledger (I12).
async function deleteAccount(env, me) {
  const id = me.id;
  if ((me.role === "admin" || me.is_admin) && !(await env.DB.prepare("SELECT 1 FROM users WHERE role = 'admin' AND status = 'active' AND id != ?").bind(id).first()))
    bad("You're the only admin, so this account can't be deleted.");
  const hunts = (await env.DB.prepare("SELECT hunt FROM memberships WHERE person = ?").bind(id).all()).results.map((r) => r.hunt);
  const q = (sql, ...a) => env.DB.prepare(sql).bind(...a);
  await dropProofFiles(env, "member_id", id);
  await env.DB.batch([
    q("DELETE FROM sessions WHERE user_id = ?", id),
    q(`UPDATE deal_verifications SET founder_email = NULL, token_hash = NULL, file_key = NULL, investor_name = NULL,
       status = CASE WHEN status IN ('waiting', 'not_yet') THEN 'canceled' ELSE status END WHERE member_id = ?`, id),
    q("DELETE FROM checkins WHERE member_id = ?", id),
    q("DELETE FROM api_keys WHERE user_id = ?", id),
    q("DELETE FROM passkeys WHERE user_id = ?", id),
    q("DELETE FROM webauthn_challenges WHERE user_id = ?", id),
    q("DELETE FROM login_codes WHERE email = ?", me.email),
    q("DELETE FROM rec_segments WHERE rec_id IN (SELECT id FROM recordings WHERE member_id = ?)", id),
    q("DELETE FROM recordings WHERE member_id = ?", id),
    ...["scores", "investments", "pledges", "intros", "deal_updates", "lessons", "messages", "objections"].map((t) => q(`DELETE FROM ${t} WHERE member_id = ?`, id)),
    q("DELETE FROM objections WHERE nomination_id IN (SELECT id FROM nominations WHERE nominated_by = ?)", id),
    q("DELETE FROM nominations WHERE nominated_by = ?", id),
    q("DELETE FROM blocks WHERE user_id = ?1 OR blocked_id = ?1", id),
    q("DELETE FROM hunt_invites WHERE invited_by = ? OR email = ?", id, me.email),
    q("DELETE FROM join_requests WHERE email = ?", me.email),
    q("DELETE FROM memberships WHERE person = ?", id),
    q(`UPDATE users SET email = ?, name = 'Former member', status = 'deleted', role = 'member', demo = 0, notify_deals = 0, notify_digest = 0,
       network = NULL, headline = NULL, location = NULL, bio = NULL, focus = NULL, check_size = NULL, linkedin = NULL, twitter = NULL,
       website = NULL, photo = NULL, photo_at = NULL, thesis = NULL, involvement = NULL, record_link = NULL, tier = NULL, invited_by = NULL,
       investor_type = NULL, years_investing = NULL
       WHERE id = ?`, `deleted-${id}@deleted.invalid`, id),
    // each hunt they were in carries on, as when someone leaves
    ...hunts.flatMap((h) => [
      q(`UPDATE memberships SET role = 'lead' WHERE hunt = ?1 AND NOT EXISTS (SELECT 1 FROM memberships WHERE hunt = ?1 AND role = 'lead')
        AND person = (SELECT person FROM memberships WHERE hunt = ?1 ORDER BY joined_at, person LIMIT 1)`, h),
      q(`DELETE FROM hunts WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM memberships WHERE hunt = ?1)
        AND NOT EXISTS (SELECT 1 FROM deals WHERE home_hunt = ?1)`, h),
    ]),
  ]);
  try { await hub(env).fetch("https://hub/kick", { method: "POST", body: JSON.stringify({ user_id: id }) }); } catch {}
  await notify(env, { type: "changed", what: "members" });
  return json({ ok: true }, 200, { "Set-Cookie": SIGNED_OUT });
}

// App Review. Apple's reviewer signs in with REVIEW_EMAIL and the fixed REVIEW_CODE, no inbox needed.
// That account is a read-only demo: it sits only in a sample hunt of made-up deals, so it never sees a real deal,
// and a made-up member brought them, so the reviewer can Report, Block and Unblock. Every sign-in puts it back
// in shape, and if the reviewer deletes it, the next sign-in makes a fresh one.
const SAMPLE_HUNT = "5a3e0000-0000-4000-8000-000000000001";
const SAMPLE_MEMBER = "5a3e0000-0000-4000-8000-000000000002";
// Apple (2.1) asked for a demo with content from several members, so the sample hunt has five made-up
// members, six made-up deals and their calls. Every name, company and round here is invented.
const SAMPLE_PEOPLE = [
  { id: SAMPLE_MEMBER, name: "Sam Sample" },
  { id: "5a3e0000-0000-4000-8000-000000000003", name: "Priya Natarajan" },
  { id: "5a3e0000-0000-4000-8000-000000000004", name: "David Okafor" },
  { id: "5a3e0000-0000-4000-8000-000000000005", name: "Elena Ruiz" },
  { id: "5a3e0000-0000-4000-8000-000000000006", name: "Marcus Bell" },
];
const [P_SAM, P_PRIYA, P_DAVID, P_ELENA, P_MARCUS] = SAMPLE_PEOPLE.map((p) => p.id);
const SAMPLE_NOTE = "Sample deal for App Review. Made up: no real company, founder or round.";
const SAMPLE_DEALS = [
  { id: "5a3e0000-0000-4000-8000-0000000000d1", by: P_SAM, days: 9, company: "Sample: Fieldline Robotics", sector: "Agriculture",
    one_liner: "Small solar robots that pull weeds on vegetable farms, so growers spray less.", round_type: "SAFE",
    raise_amount: "$1.5M", valuation_cap: "$12M", min_check: "$5,000", min_tier: 5000,
    why_now: "Sample text: farm labor is short and growers are paying more for chemicals." },
  { id: "5a3e0000-0000-4000-8000-0000000000d2", by: P_PRIYA, days: 7, company: "Sample: Harbor Health Records", sector: "Health",
    one_liner: "One plain record of a patient's visits that the patient owns and can share with any doctor.", round_type: "Priced round",
    raise_amount: "$3M", valuation_cap: "$20M", min_check: "$10,000", min_tier: 10000,
    why_now: "Sample text: new rules make clinics hand records to patients on request." },
  { id: "5a3e0000-0000-4000-8000-0000000000d3", by: P_DAVID, days: 6, company: "Sample: Kiln Housing", sector: "Housing",
    one_liner: "Factory-built starter homes that go up in a week and cost a third less.", round_type: "SAFE",
    raise_amount: "$2M", valuation_cap: "$15M", min_check: "$25,000", min_tier: 25000,
    why_now: "Sample text: towns are changing zoning to allow smaller homes." },
  { id: "5a3e0000-0000-4000-8000-0000000000d4", by: P_ELENA, days: 4, company: "Sample: Quarry Labs", sector: "Climate",
    one_liner: "Cement that cures with half the carbon and costs the same, made from mine waste.", round_type: "SAFE",
    raise_amount: "$2.5M", valuation_cap: "$18M", min_check: "$10,000", min_tier: 10000,
    why_now: "Sample text: builders are starting to pay more for low-carbon concrete." },
  { id: "5a3e0000-0000-4000-8000-0000000000d5", by: P_MARCUS, days: 2, company: "Sample: Millbrook Robotics", sector: "Manufacturing",
    one_liner: "Robot arms that small machine shops can set up in an afternoon, no programmer needed.", round_type: "Priced round",
    raise_amount: "$4M", valuation_cap: "$25M", min_check: "$15,000", min_tier: 15000,
    why_now: "Sample text: small shops can't hire enough machinists." },
  { id: "5a3e0000-0000-4000-8000-0000000000d6", by: P_PRIYA, days: 1, company: "Sample: Kestrel Grid", sector: "Energy",
    one_liner: "Batteries that sit next to factories and sell power back when prices are high.", round_type: "SAFE",
    raise_amount: "$1M", valuation_cap: "$10M", min_check: "$5,000", min_tier: 5000,
    why_now: "Sample text: power prices swing more each year." },
];
// Made-up calls: [deal, member, yes, why]
const SAMPLE_CALLS = [
  [0, P_PRIYA, 1, "Sample call: growers I know would pay for this today."], [0, P_DAVID, 1, "Sample call: simple hardware, clear buyer."],
  [0, P_ELENA, 0, "Sample call: robots in mud break often; I'd wait for field data."],
  [1, P_SAM, 1, "Sample call: patients want this and clinics have to allow it."], [1, P_MARCUS, 0, "Sample call: hospitals buy slowly."],
  [2, P_SAM, 1, "Sample call: cheaper homes sell themselves."], [2, P_PRIYA, 1, "Sample call: the factory is already running."],
  [2, P_ELENA, 1, "Sample call: zoning is moving their way."],
  [3, P_DAVID, 1, "Sample call: same price, less carbon is an easy sell."], [3, P_MARCUS, 1, "Sample call: strong founders, real pilots."],
  [4, P_SAM, 1, "Sample call: every shop owner I asked wants one."], [4, P_ELENA, 0, "Sample call: big players could copy this."],
  [5, P_DAVID, 1, "Sample call: good timing and a small first check."],
];
const SAMPLE_UPDATES = [
  [0, P_SAM, "Sample update: the founders sent their first-quarter numbers."],
  [3, P_ELENA, "Sample update: a second builder signed a pilot."],
  [4, P_MARCUS, "Sample update: the founders added a demo video."],
];
async function ensureReviewAccount(env, email) {
  const t = now(), day = 86400, q = (sql, ...a) => env.DB.prepare(sql).bind(...a);
  const u0 = await env.DB.prepare("SELECT id, status FROM users WHERE email = ?").bind(email).first();
  if (!u0) await insertRow(env, "users", { id: crypto.randomUUID(), email, created_at: t, name: "App Review", role: "observer", status: "active" }).run();
  else if (u0.status !== "active") await q("UPDATE users SET status = 'active' WHERE id = ?", u0.id).run();
  const u = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
  await env.DB.batch([
    q("INSERT OR IGNORE INTO hunts (id, name, created_at) VALUES (?, 'Sample hunt (App Review)', ?)", SAMPLE_HUNT, t),
    ...SAMPLE_PEOPLE.map((p, i) => q(`INSERT OR IGNORE INTO users (id, email, created_at, name, role, status, demo, notify_deals, notify_digest, headline, bio)
       VALUES (?, ?, ?, ?, 'observer', 'active', 1, 0, 0, 'Made-up member for App Review',
       'This member is made up, so the reviewer can try Report and Block without touching anyone real.')`,
      p.id, i ? `sample-member-${i + 1}@example.invalid` : "sample-member@example.invalid", t, p.name)),
    q("UPDATE users SET role = 'observer', demo = 1, notify_deals = 0, notify_digest = 0, terms_accepted_at = COALESCE(terms_accepted_at, ?) WHERE id = ?", t, u.id),
    q("DELETE FROM memberships WHERE person = ? AND hunt != ?", u.id, SAMPLE_HUNT),
    ...SAMPLE_PEOPLE.map((p, i) => q("INSERT OR IGNORE INTO memberships (person, hunt, role, joined_at) VALUES (?, ?, ?, ?)", p.id, SAMPLE_HUNT, i ? "member" : "lead", t)),
    q("INSERT OR IGNORE INTO memberships (person, hunt, role, joined_at) VALUES (?, ?, 'member', ?)", u.id, SAMPLE_HUNT, t),
    ...SAMPLE_DEALS.map((d) => q(`INSERT OR IGNORE INTO deals (id, poster_id, company, sector, one_liner, round_type, raise_amount, valuation_cap,
       min_check, min_tier, how_found, why_now, status, home_hunt, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'reviewing', ?, ?, ?)`,
      d.id, d.by, d.company, d.sector, d.one_liner, d.round_type, d.raise_amount, d.valuation_cap, d.min_check, d.min_tier,
      SAMPLE_NOTE, d.why_now, SAMPLE_HUNT, t - d.days * day, t - d.days * day)),
    // The first three sample deals were seeded before the other made-up members: move them to their made-up sharers.
    ...SAMPLE_DEALS.map((d) => q("UPDATE deals SET poster_id = ?, how_found = ? WHERE id = ? AND home_hunt = ?", d.by, SAMPLE_NOTE, d.id, SAMPLE_HUNT)),
    ...SAMPLE_CALLS.map(([i, m, yes, why]) => q("INSERT OR IGNORE INTO scores (deal_id, member_id, yes, why, updated_at) VALUES (?, ?, ?, ?, ?)",
      SAMPLE_DEALS[i].id, m, yes, why, t - SAMPLE_DEALS[i].days * day + 3600)),
    ...SAMPLE_UPDATES.map(([i, m, body], k) => q("INSERT OR IGNORE INTO deal_updates (id, deal_id, member_id, body, created_at) VALUES (?, ?, ?, ?, ?)",
      `5a3e0000-0000-4000-8000-0000000000e${k + 1}`, SAMPLE_DEALS[i].id, m, body, t - day)),
  ]);
}

async function currentUser(request, env) {
  const token = getCookie(request, COOKIE);
  if (!token) return null;
  const u = await env.DB.prepare(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'active'`
  ).bind(await sha256(token), now()).first();
  return u ? asViewed(request, u) : null;
}

// An admin can switch to member view and back. In member view the whole server treats them
// as a member (role = 'member'), so they see only what a member would. The switch is a cookie that can only take
// a role away, never give one: it is ignored on any account whose stored role isn't admin. is_admin keeps the
// real role for the switch itself and for the one guard that must not drop (the last admin can't delete themselves).
const VIEW_COOKIE = "sh_view";
function asViewed(request, u) {
  if (u.role !== "admin") return u;
  u.is_admin = true;
  return getCookie(request, VIEW_COOKIE) === "member" ? { ...u, role: "member", view: "member" } : u;
}
const viewCookie = (as) => as === "member"
  ? `${VIEW_COOKIE}=member; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_TTL}`
  : `${VIEW_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

// A new signed-in session: the row to insert alongside the sign-in, and the cookie that carries it.
const sessionCookie = (token, maxAge) => `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
const SIGNED_OUT = sessionCookie("", 0);
async function newSession(env, userId, t) {
  const token = randomToken();
  return {
    insert: env.DB.prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)").bind(await sha256(token), userId, t, t + SESSION_TTL),
    cookie: sessionCookie(token, SESSION_TTL),
  };
}

function publicUser(u) {
  return { id: u.id, email: u.email, name: u.name || u.email.split("@")[0], role: u.role, network: u.network || "", created_at: u.created_at, last_login: u.last_login ?? null,
    terms_accepted_at: u.terms_accepted_at ?? null, notify_deals: u.notify_deals !== 0, notify_digest: u.notify_digest !== 0,
    headline: u.headline || "", location: u.location || "", bio: u.bio || "", focus: u.focus || "", check_size: u.check_size || "",
    tier: u.tier ?? null, thesis: u.thesis || "", involvement: u.involvement || "",
    investor_type: u.investor_type || "", years_investing: u.years_investing ?? null,
    linkedin: u.linkedin || "", twitter: u.twitter || "", website: u.website || "", photo_at: u.photo_at ?? null, cohort: u.cohort ?? null,
    accredited: u.accredited ?? null, statement_at: u.statement_at ?? null, deals_open_at: dealsOpenAt(u), demo: !!u.demo,
    ...(u.is_admin ? { is_admin: true, view: u.view || "admin" } : {}) };
}

async function updateMe(request, env, me) {
  const b = await readJson(request);
  const name = clean(b.name, 80);
  if (!name) bad("Name is required.");
  if (String(b.tier ?? "").trim() && !dollars(b.tier)) bad("Check size should be an amount, like 25,000.");
  const handle =(v) => { const h = clean(v, 120); if (!h) return null; const m = h.match(/^@?([A-Za-z0-9_]{1,15})$/); return m ? "https://x.com/" + m[1] : cleanUrl(h); };
  const f = { headline: clean(b.headline, 120), location: clean(b.location, 80), bio: clean(b.bio, 1000), focus: clean(b.focus, 200),
    linkedin: cleanUrl(b.linkedin), twitter: handle(b.twitter), website: cleanUrl(b.website),
    tier: dollars(b.tier), thesis: clean(b.thesis, 400),
    involvement: INVOLVEMENT.includes(b.involvement) ? b.involvement : null,
    investor_type: Object.hasOwn(INVESTOR_TYPES, b.investor_type) ? b.investor_type : null,
    years_investing: String(b.years_investing ?? "").trim() === "" ? null : Number(b.years_investing) };
  if (f.years_investing !== null && !(Number.isInteger(f.years_investing) && f.years_investing >= 0 && f.years_investing <= 80)) bad("Years investing should be a whole number, like 3.");
  await env.DB.prepare(`UPDATE users SET name = ?, network = ?, headline = ?, location = ?, bio = ?, focus = ?, tier = ?, thesis = ?, involvement = ?, investor_type = ?, years_investing = ?, linkedin = ?, twitter = ?, website = ? WHERE id = ?`)
    .bind(name, clean(b.network, 500), f.headline, f.location, f.bio, f.focus, f.tier, f.thesis, f.involvement, f.investor_type, f.years_investing, f.linkedin, f.twitter, f.website, me.id).run();
  await notify(env, { type: "changed", what: "members" });
  const u = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(me.id).first();
  if (me.accredited == null && !u.demo) await sendMail(env, u.email, ...welcomeMail(env, u));
  return json({ ok: true, user: publicUser(u) });
}

// Sent once, after the first investor statement: when deals open for them, and why there's a wait.
function welcomeMail(env, u) {
  const first = firstName(u), hi = first ? `${first}, ` : "", link = "https://staghunts.com/app", open = dealsOpenAt(u);
  const deals = open === null ? "Deals from other members are for accredited investors. You can still bring deals, start a hunt and build your record."
    : open <= now() ? "Deals from other members are open to you now."
    : `Deals from other members open for you on ${longDate(open)}, 30 days after your investor statement. The wait keeps founders' rounds private and lawful. Until then, you can bring a deal, start a hunt and fill in your profile.`;
  return [`Welcome to ${env.APP_NAME}`,
    `${hi}you're in.\n\n${deals}\n\n${link}`,
    mailLayout(env.APP_NAME,
      mailKicker(`${escHtml(hi)}you're in`) + mailTitle(`Welcome to ${escHtml(env.APP_NAME)}`) +
      mailPara(escHtml(deals), 6) + mailBtn(link, "Open Stag Hunt"))];
}

// Realtime

async function connectWs(request, env, me) {
  if (request.headers.get("Upgrade") !== "websocket") return json({ error: "expected_websocket" }, 426);
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return json({ error: "bad_origin" }, 403);
  const headers = new Headers(request.headers);
  headers.set("X-Member", JSON.stringify({ id: me.id, name: me.name || me.email.split("@")[0], observer: me.role === "observer" }));
  return hub(env).fetch("https://hub/connect", { headers });
}

function hub(env) { return env.HUB.get(env.HUB.idFromName("stag-hunt")); }

// With `to` (a list of member ids), only those members' open apps hear it.
async function notify(env, payload, to) {
  try { await hub(env).fetch("https://hub/broadcast", { method: "POST", body: JSON.stringify(to ? { ...payload, _to: to } : payload) }); } catch (e) { console.error("notify", e); }
}

// Stats

async function totals(env) {
  return env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM deals) AS deals_reviewed,
       (SELECT COUNT(DISTINCT deal_id) FROM investments) AS deals_invested,
       (SELECT COALESCE(SUM(amount_cents),0) FROM investments) AS invested_cents,
       (SELECT COALESCE(SUM(realized_cents),0) FROM investments) AS realized_cents,
       (SELECT COALESCE(SUM(COALESCE(paper_cents, amount_cents)),0) FROM investments) AS paper_cents`
  ).first();
}

async function overview(env, me) {
  const t = await totals(env);
  const [members, recent, toScore] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE status = 'active' AND role != 'observer'").first(),
    env.DB.prepare(
      `SELECT d.id, d.company, d.one_liner, d.status, d.created_at, d.poster_id, COALESCE(u.name,u.email) AS poster,
              (SELECT COUNT(*) FROM scores s WHERE s.deal_id = d.id AND s.yes = 1) AS yes_count,
              (SELECT COUNT(*) FROM scores s WHERE s.deal_id = d.id) AS score_count
       FROM deals d JOIN users u ON u.id = d.poster_id WHERE ${fitsSql(me)} ORDER BY d.created_at DESC LIMIT 5`).all(),
    env.DB.prepare(
      `SELECT d.id, d.company, d.poster_id FROM deals d WHERE d.status IN ('reviewing','founder_call') AND d.poster_id != ?1 AND ${fitsSql(me)}
       AND NOT EXISTS (SELECT 1 FROM scores s WHERE s.deal_id = d.id AND s.member_id = ?1) ORDER BY d.created_at DESC`).bind(me.id).all(),
  ]);
  const [lockedOpen, lookBack] = await Promise.all([
    env.DB.prepare(`SELECT d.id, d.company FROM pledges p JOIN deals d ON d.id = p.deal_id WHERE p.member_id = ? AND p.locked_at IS NOT NULL
      AND d.status NOT IN ('passed','dead') AND NOT EXISTS (SELECT 1 FROM investments i WHERE i.deal_id = p.deal_id AND i.member_id = p.member_id)`).bind(me.id).all(),
    env.DB.prepare(`SELECT d.id, d.company FROM deals d WHERE d.outcome IS NULL AND d.pending_outcome IS NULL AND d.created_at < ? AND (d.poster_id = ? OR (? = 'admin' AND ${inHuntSql(me)})) ORDER BY d.created_at LIMIT 5`)
      .bind(now() - 180 * 86400, me.id, me.role).all(),
  ]);
  // Outcomes someone else reported on deals you brought or called, waiting for a second member.
  const toConfirm = me.role === "observer" ? { results: [] } : await env.DB.prepare(`SELECT d.id, d.company, d.pending_outcome FROM deals d
    WHERE d.pending_outcome IS NOT NULL AND d.pending_by != ?1
      AND (d.poster_id = ?1 OR EXISTS (SELECT 1 FROM scores s WHERE s.deal_id = d.id AND s.member_id = ?1)) ORDER BY d.pending_at LIMIT 5`).bind(me.id).all();
  const scorecard = await groupScorecard(env);
  const [scoredSet, blocked] = await Promise.all([myScored(env, me), blockedIds(env, me)]);
  // the App Review demo gets no real numbers, only its sample hunt
  if (me.demo) return json({ totals: { deals_reviewed: 3, deals_invested: 0, invested_cents: 0, realized_cents: 0, paper_cents: 0 }, members: 2,
    recent: recent.results.filter((d) => !blocked.has(d.poster_id)).map((d) => hideScores(d, me, scoredSet)),
    to_score: toScore.results.filter((d) => !blocked.has(d.poster_id)), scorecard: null,
    nudges: { locked_open: [], look_back: [], to_confirm: [] } });
  // the group's dollar totals are for cleared accounts (I16)
  return json({ totals: cleared(me) ? t : { ...t, invested_cents: 0, realized_cents: 0, paper_cents: 0 }, members: members.n, recent: recent.results.filter((d) => !blocked.has(d.poster_id)).map((d) => hideScores(d, me, scoredSet)),
    to_score: toScore.results.filter((d) => !blocked.has(d.poster_id)), scorecard,
    nudges: { locked_open: lockedOpen.results, look_back: lookBack.results, to_confirm: toConfirm.results } });
}


// Data opens once members have shared this many real deals. Demo-account deals don't count.
const DATA_OPENS_AT = 100;
async function dataProgress(env) {
  const r = await env.DB.prepare(`SELECT COUNT(*) AS n FROM deals d JOIN users u ON u.id = d.poster_id WHERE COALESCE(u.demo,0) = 0 AND ${countsSql("d")}`).first();
  return new Response(JSON.stringify({ deals: r?.n || 0, goal: DATA_OPENS_AT }), {
    headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=300" },
  });
}

// Where the group stands, in plain numbers. Demo-account deals and the demo account are left out. Day 1 = the day the first deal is posted.
async function groupScorecard(env) {
  const first = await env.DB.prepare("SELECT MIN(d.created_at) AS t FROM deals d JOIN users u ON u.id = d.poster_id WHERE COALESCE(u.demo,0) = 0").first();
  const day1 = first && first.t ? first.t : null;
  const from = day1 || 0;
  const r = await env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM users WHERE status = 'active' AND role != 'observer' AND COALESCE(demo,0) = 0) AS members,
       (SELECT COUNT(*) FROM (SELECT d.* FROM deals d JOIN users du ON du.id = d.poster_id WHERE COALESCE(du.demo,0) = 0) WHERE created_at >= ?1) AS deals,
       (SELECT COUNT(DISTINCT d.poster_id) FROM deals d JOIN users u ON u.id = d.poster_id
          WHERE u.status = 'active' AND u.role != 'observer' AND COALESCE(u.demo,0) = 0 AND d.created_at >= ?1) AS posters,
       (SELECT COUNT(*) FROM (SELECT d.* FROM deals d JOIN users du ON du.id = d.poster_id WHERE COALESCE(du.demo,0) = 0) d WHERE d.created_at >= ?1 AND
          (SELECT COUNT(*) FROM scores s WHERE s.deal_id = d.id AND s.member_id != d.poster_id) >=
          (SELECT COUNT(*) FROM users u WHERE u.status = 'active' AND u.role != 'observer' AND COALESCE(u.demo,0) = 0 AND u.id != d.poster_id
             AND (u.role != 'member' OR u.tier IS NULL OR d.min_tier IS NULL OR d.min_tier <= u.tier))) AS rated_all,
       (SELECT COUNT(*) FROM (SELECT d.* FROM deals d JOIN users du ON du.id = d.poster_id WHERE COALESCE(du.demo,0) = 0) d WHERE d.created_at >= ?1 AND (
          EXISTS (SELECT 1 FROM pledges p WHERE p.deal_id = d.id AND p.member_id != d.poster_id) OR
          EXISTS (SELECT 1 FROM investments i WHERE i.deal_id = d.id AND i.member_id != d.poster_id))) AS live,
       (SELECT COUNT(*) FROM applications WHERE created_at >= ?1) AS applications`
  ).bind(from).first();
  const day = day1 ? Math.floor((now() - day1) / 86400) + 1 : null;
  return { day1, day, ...r };
}

// Growth page for the admin: weekly counts for the last 8 weeks, and who to write to.
// A week is 7 days ending now. A member's first call time is when they locked it (calls can't change).
// Demo and observer accounts are left out.
async function growth(env) {
  const t = now(), W = 7 * 86400, weeks = 8, from = t - weeks * W;
  const real = "u.demo IS NOT 1 AND u.role != 'observer'";
  const [joined, acts] = await Promise.all([
    env.DB.prepare(`SELECT u.created_at AS at FROM users u WHERE ${real} AND u.created_at >= ?`).bind(from).all(),
    env.DB.prepare(
      `SELECT d.poster_id AS member_id, d.created_at AS at, 'deal' AS kind FROM deals d JOIN users u ON u.id = d.poster_id WHERE ${real}
       UNION ALL
       SELECT s.member_id, s.updated_at, 'call' FROM scores s JOIN users u ON u.id = s.member_id WHERE ${real}`).all(),
  ]);
  const wk = (at) => Math.floor((t - at) / W);            // 0 = this week
  const rows = [];
  for (let i = weeks - 1; i >= 0; i--) rows.push({ start: t - (i + 1) * W, members: 0, deals: 0, calls: 0, active: 0, came_back: 0 });
  const row = (at) => { const i = wk(at); return i >= 0 && i < weeks ? rows[weeks - 1 - i] : null; };
  for (const j of joined.results) { const r = row(j.at); if (r) r.members++; }
  const activeIn = new Map();                              // member -> set of week numbers (0 = this week)
  for (const a of acts.results) {
    const r = row(a.at); if (r) r[a.kind === "deal" ? "deals" : "calls"]++;
    if (!activeIn.has(a.member_id)) activeIn.set(a.member_id, new Set());
    activeIn.get(a.member_id).add(wk(a.at));
  }
  for (let i = 0; i < weeks; i++) {
    const r = rows[weeks - 1 - i];
    for (const set of activeIn.values()) if (set.has(i)) { r.active++; if ([...set].some((w) => w > i)) r.came_back++; }
  }
  // Who to write to: first deal or call between 7 and 14 days ago, not yet marked done.
  const due = await env.DB.prepare(
    `WITH firsts AS (
       SELECT member_id, MIN(at) AS at FROM (
         SELECT poster_id AS member_id, created_at AS at FROM deals
         UNION ALL SELECT member_id, updated_at FROM scores) GROUP BY member_id)
     SELECT u.id, u.name, u.email, f.at,
       (SELECT company FROM deals WHERE poster_id = u.id AND created_at = f.at LIMIT 1) AS shared,
       (SELECT d.company FROM scores s JOIN deals d ON d.id = s.deal_id WHERE s.member_id = u.id AND s.updated_at = f.at LIMIT 1) AS called
     FROM firsts f JOIN users u ON u.id = f.member_id
     WHERE ${real} AND u.status = 'active' AND f.at <= ?1 AND f.at > ?2
       AND NOT EXISTS (SELECT 1 FROM checkins c WHERE c.member_id = u.id)
     ORDER BY f.at`).bind(t - W, t - 2 * W).all();
  return json({ now: t, weeks: rows, to_email: due.results.map((r) => ({ id: r.id, name: r.name, email: r.email, at: r.at,
    did: r.shared ? "shared" : "called", company: r.shared || r.called })) });
}

// Members

async function updatePhoto(request, env, me) {
  const b = await readJson(request);
  if (b.remove) await env.DB.prepare("UPDATE users SET photo = NULL, photo_at = NULL WHERE id = ?").bind(me.id).run();
  else {
    const d = String(b.photo || "");
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(d)) bad("That photo didn't upload. Try a JPEG or PNG.");
    if (d.length > 300000) bad("That photo is too large.");
    await env.DB.prepare("UPDATE users SET photo = ?, photo_at = ? WHERE id = ?").bind(d, now(), me.id).run();
  }
  await notify(env, { type: "changed", what: "members" });
  const u = await env.DB.prepare("SELECT photo_at FROM users WHERE id = ?").bind(me.id).first();
  return json({ ok: true, photo_at: u.photo_at });
}

async function getPhoto(env, id, me) {
  const u = await env.DB.prepare("SELECT photo, demo FROM users WHERE id = ? AND status = 'active'").bind(id).first();
  if (!u || !u.photo || (me.role !== "admin" && !!u.demo !== !!me.demo)) throw new HttpError(404, "not_found", "No photo.");
  const [, type, b64] = u.photo.match(/^data:(image\/[a-z]+);base64,(.+)$/);
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  return new Response(bytes, { headers: { "Content-Type": type, "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
}

async function getMember(env, id, me) {
  const { results } = await env.DB.prepare(MEMBERS_SQL + " AND u.id = ?").bind(now() - 30 * 86400, id).all();
  // Observers have no member page, and the App Review demo and real members never see each other, by direct link too. Admins see everyone.
  const m0 = results[0];
  if (!m0 || (me.role !== "admin" && (!!m0.demo !== !!me.demo || (m0.role === "observer" && !m0.demo)))) throw new HttpError(404, "not_found", "Member not found.");
  // Outside your hunts, a member's page is not found, by direct link too.
  if (me.role !== "admin" && !(await huntMateIds(env, me)).has(m0.id)) throw new HttpError(404, "not_found", "Member not found.");
  const deals = (await env.DB.prepare(`SELECT d.id, d.company, d.one_liner, d.status, d.created_at FROM deals d WHERE d.poster_id = ? AND ${fitsSql(me)} ORDER BY d.created_at DESC LIMIT 20`).bind(id).all()).results;
  // What they actually back, learned from every yes or no on other members' deals
  const calls = (await env.DB.prepare(`SELECT s.yes, d.sector, d.round_type, d.min_tier FROM scores s JOIN deals d ON d.id = s.deal_id
    WHERE s.member_id = ? AND d.poster_id != ? AND ${fitsSql(me)}`).bind(id, id).all()).results;   // Only deals the viewer could see (I6)
  const tally = (key) => {
    const m = {};
    for (const c of calls) { const k = (c[key] || "").toString().trim(); if (!k) continue; const t = (m[k.toLowerCase()] ||= { name: k, yes: 0, n: 0 }); t.n++; t.yes += c.yes; }
    return Object.values(m).sort((a, b) => b.yes - a.yes || b.n - a.n).slice(0, 5);
  };
  const taste = { calls: calls.length, yes: calls.filter((c) => c.yes).length, sectors: tally("sector"), rounds: tally("round_type") };
  const blocked = (await blockedIds(env, me)).has(id);
  return json({ member: me.role === "admin" ? results[0] : noMoney(hideEmail(results[0], me), me), deals: cleared(me) || id === me.id ? deals : [], taste, blocked });
}

const MEMBERS_SQL = `SELECT u.id, u.email, COALESCE(u.name, u.email) AS name, u.role, u.demo, u.network, u.created_at, u.last_login,
       u.headline, u.location, u.bio, u.focus, u.check_size, u.tier, u.thesis, u.involvement, u.linkedin, u.twitter, u.website, u.photo_at, u.cohort,
       (SELECT COUNT(*) FROM scores s JOIN deals d ON d.id = s.deal_id WHERE s.member_id = u.id AND d.poster_id != u.id AND s.yes = 1) AS yes_on_others,
       (SELECT COUNT(*) FROM deals d WHERE d.poster_id = u.id) AS deals_posted,
       (SELECT COUNT(*) FROM deals d WHERE d.poster_id = u.id AND d.created_at > ?) AS deals_30d,
       (SELECT MAX(created_at) FROM deals d WHERE d.poster_id = u.id) AS last_deal_at,
       (SELECT COUNT(*) FROM scores s WHERE s.member_id = u.id) AS scores_given,
       (SELECT COALESCE(SUM(amount_cents),0) FROM investments i WHERE i.member_id = u.id) AS invested_cents,
       (SELECT COUNT(*) FROM investments i WHERE i.member_id = u.id) AS investments,
       (SELECT COUNT(*) FROM deals d WHERE d.poster_id != u.id AND d.created_at >= u.created_at
          AND (u.role != 'member' OR u.tier IS NULL OR d.min_tier IS NULL OR d.min_tier <= u.tier)) AS scores_possible,
       (SELECT COUNT(*) FROM scores s JOIN deals d ON d.id = s.deal_id WHERE s.member_id = u.id AND d.poster_id != u.id) AS scores_on_others,
       (SELECT COUNT(*) FROM pledges p WHERE p.member_id = u.id AND p.locked_at IS NOT NULL) AS pledges_locked,
       (SELECT COUNT(*) FROM pledges p WHERE p.member_id = u.id AND p.locked_at IS NOT NULL
          AND EXISTS (SELECT 1 FROM investments i WHERE i.deal_id = p.deal_id AND i.member_id = u.id)) AS pledges_kept,
       (SELECT COUNT(*) FROM scores s JOIN deals d ON d.id = s.deal_id WHERE s.member_id = u.id AND d.outcome IS NOT NULL AND ${countsSql("d")}) AS calls,
       (SELECT COUNT(*) FROM scores s JOIN deals d ON d.id = s.deal_id WHERE s.member_id = u.id AND d.outcome IS NOT NULL AND ${countsSql("d")}
          AND s.yes = (d.outcome IN ${GOOD_SQL})) AS calls_right
     FROM users u WHERE u.status = 'active'`;

// Anyone can join, so members see each other's names, not email addresses (admins and the person themselves still do).
const hideEmail = (u, me) => (u.id === me.id ? u : { ...u, email: "" });
// Dollar figures about other members are for cleared accounts (I16): until then a new account sees who is here,
// not what anyone has put in or the checks they write. Everyone sees their own.
const noMoney = (u, me) => (u.id === me.id || cleared(me) ? u : { ...u, invested_cents: 0, investments: 0, tier: null, check_size: null });

// You plus everyone who shares at least one hunt with you.
async function huntMateIds(env, me) {
  const { results } = await env.DB.prepare(`SELECT DISTINCT m2.person FROM memberships m1 JOIN memberships m2 ON m2.hunt = m1.hunt WHERE m1.person = ?`).bind(me.id).all();
  return new Set([me.id, ...results.map((r) => r.person)]);
}
async function listMembers(env, me) {
  const since = now() - 30 * 86400;
  const { results: all } = await env.DB.prepare(MEMBERS_SQL + " ORDER BY u.created_at").bind(since).all();
  // the App Review demo sees only the made-up members, and nobody else sees them
  const results = all.filter((u) => !!u.demo === !!(me && me.demo));
  // Members see only themselves and people they share a hunt with.
  // There is no list of everyone on Stag Hunt; you invite people by email. Admins still see everyone.
  const mates = me && me.role !== "admin" ? await huntMateIds(env, me) : null;
  // The App Review accounts are read-only and are never listed as members.
  const shown = me && me.role === "admin" ? results : results.filter((u) => u.role !== "observer" && !!mates && mates.has(u.id)).map((u) => noMoney(hideEmail(u, me), me));
  if (env.RATINGS === "on" && me) await addRatings(env, me, shown);
  return json({ members: shown });
}

// Call rating (src/rating.js). Added to /api/members only while env.RATINGS = "on". Pending legal review.
// Built only from yes/no calls on deals with a confirmed outcome; no dollar amounts. Each person sees their own
// rating and the ratings of people they share a hunt with, nobody else's (I7, I20). It never changes which deals
// anyone sees, who hears about a deal, or what order deals come in, and it is never shown on a deal.
async function addRatings(env, me, members) {
  const [calls, mates] = await Promise.all([
    env.DB.prepare(`SELECT s.deal_id AS deal, s.member_id AS member, s.yes, d.outcome, d.outcome_at AS at
      FROM scores s JOIN deals d ON d.id = s.deal_id WHERE d.outcome IS NOT NULL AND ${countsSql("d")} AND s.member_id != d.poster_id`).all(),
    env.DB.prepare(`SELECT DISTINCT m2.person FROM memberships m1 JOIN memberships m2 ON m2.hunt = m1.hunt WHERE m1.person = ?`).bind(me.id).all(),
  ]);
  const ratings = rate(calls.results);
  const sees = new Set([me.id, ...mates.results.map((r) => r.person)]);
  for (const u of members) {
    if (!sees.has(u.id)) continue;
    const r = ratings.get(u.id);
    u.rating = r ? r.rating : null;
    u.rating_n = r ? r.n : 0;
    u.rating_new = !r || r.n < NEW_UNDER;
  }
}

// The Stag List and the game around it (src/game.js).
// Members only (I20): each person sees themselves and the people they share a hunt with, like the rating.
// Company names show only for deals the viewer could open anyway (fitsSql); other hunts' names stay hidden.
// Hunt names do show, to every member.
// It never changes which deals anyone sees, who hears about a deal, or what order deals come in.
async function gameBoard(env, me) {
  if (me.role === "observer" && !me.demo) throw new HttpError(404, "not_found", "Not found.");
  const demo = me.demo ? 1 : 0;
  const [calls, deals, mates, people, hunts, shares] = await Promise.all([
    env.DB.prepare(`SELECT s.deal_id AS deal, s.member_id AS member, s.yes, d.outcome, d.outcome_at AS at
      FROM scores s JOIN deals d ON d.id = s.deal_id JOIN users u ON u.id = d.poster_id
      WHERE d.outcome IS NOT NULL AND ${countsSql("d")} AND s.member_id != d.poster_id AND COALESCE(u.demo,0) = ?`).bind(demo).all(),
    env.DB.prepare(`SELECT d.id, d.company, d.poster_id AS poster, d.home_hunt AS hunt, d.outcome, d.outcome_at AS at, d.stage, d.created_at AS shared_at,
        CASE WHEN ${fitsSql(me)} THEN 1 ELSE 0 END AS can_see
      FROM deals d JOIN users u ON u.id = d.poster_id WHERE d.outcome IS NOT NULL AND ${countsSql("d")} AND COALESCE(u.demo,0) = ?`).bind(demo).all(),
    env.DB.prepare(`SELECT DISTINCT m2.person FROM memberships m1 JOIN memberships m2 ON m2.hunt = m1.hunt WHERE m1.person = ?`).bind(me.id).all(),
    env.DB.prepare(`SELECT id, COALESCE(name, email) AS name FROM users WHERE status = 'active' AND role != 'observer' AND COALESCE(demo,0) = ?`).bind(demo).all(),
    env.DB.prepare(`SELECT h.id, h.name, EXISTS (SELECT 1 FROM memberships m WHERE m.hunt = h.id AND m.person = ?) AS mine FROM hunts h`).bind(me.id).all(),
    // Every deal shared (any outcome), for sharing streaks and the season goal. Founder applications left out.
    env.DB.prepare(`SELECT d.poster_id AS poster, d.home_hunt AS hunt, d.created_at AS at FROM deals d JOIN users u ON u.id = d.poster_id
      WHERE d.application_id IS NULL AND COALESCE(u.demo,0) = ?`).bind(demo).all(),
  ]);
  const g = play({ calls: calls.results, deals: deals.results, now: now() });
  const sees = new Set([me.id, ...mates.results.map((r) => r.person)]);
  const name = new Map(people.results.map((u) => [u.id, u.name]));
  const byId = new Map(deals.results.map((d) => [d.id, d]));
  const t = now();
  const sharedAt = (id) => shares.results.filter((d) => d.poster === id).map((d) => d.at);
  const blank = { rating: null, n: 0, title: null, season: 0, season_n: 0, shared: 0, shared_good: 0, stags: 0, first: [], contrarian: 0, earliest: 0 };
  const row = (id) => {
    const x = g.members.get(id) || blank;
    return { id, name: name.get(id), ...x, ranked: x.shared >= RANK_AT, rating_ranked: x.n >= RANK_AT, streak: streaks(sharedAt(id), t),
      first: x.first.map((d) => { const deal = byId.get(d); return { at: deal.shared_at, earned: deal.at, outcome: deal.outcome, company: deal.can_see ? deal.company : null, id: deal.can_see ? deal.id : null }; }) };
  };
  const list = [...sees].filter((id) => name.has(id)).map(row);
  const seasonList = list.filter((x) => x.season_n > 0).sort((a, b) => b.season - a.season).map((x) => ({ id: x.id, name: x.name, season: x.season, season_n: x.season_n }));
  const huntRows = hunts.results.map((h) => ({ name: h.name, mine: !!h.mine, ...(g.hunts.get(h.id) || { n: 0, good: 0, stags: 0 }) }))
    .filter((h) => h.mine || h.n > 0).map((h) => ({ ...h, ranked: h.n >= RANK_AT }));
  huntRows.sort((a, b) => (b.ranked - a.ranked) || (b.ranked ? b.good / b.n - a.good / a.n : 0) || b.stags - a.stags || b.n - a.n);
  const h2h = headToHead(g.h2h, me.id).filter((r) => sees.has(r.member) && name.has(r.member)).map((r) => ({ ...r, name: name.get(r.member) }));
  // Season goal: deals shared into your hunts since Jan 1, against one a month each for everyone in them.
  const myHunts = new Set(hunts.results.filter((h) => h.mine).map((h) => h.id));
  const { start } = seasonStart(t);
  const together = { shared: shares.results.filter((d) => myHunts.has(d.hunt) && d.at >= start).length, members: list.length, goal: goalFor(list.length) };
  // Hunt league and season awards. Hunt names show to every signed-in member;
  // a deal's company shows only to someone who could open it, and a member's name only to people who share a hunt with them.
  const L = league({ deals: deals.results, calls: calls.results, now: t });
  const huntName = new Map(hunts.results.map((h) => [h.id, h.name]));
  const mineH = new Set(hunts.results.filter((h) => h.mine).map((h) => h.id));
  const dealView = (id) => { const d = byId.get(id); return { outcome: d.outcome, company: d.can_see ? d.company : null, id: d.can_see ? d.id : null }; };
  const leagueHunts = [...L.hunts].filter(([id]) => huntName.has(id)).map(([id, x]) => ({ id, name: huntName.get(id), mine: mineH.has(id), ...x }))
    .sort((a, b) => (b.ranked - a.ranked) || b.rating - a.rating || b.n - a.n);
  const matches = L.matches.filter((m) => huntName.has(m.a) && huntName.has(m.b)).slice(0, 60).map((m) => ({ season: m.season, w: m.w, d: m.d, l: m.l,
    a: { id: m.a, name: huntName.get(m.a), mine: mineH.has(m.a), deals: m.a_deals.map(dealView) },
    b: { id: m.b, name: huntName.get(m.b), mine: mineH.has(m.b), deals: m.b_deals.map(dealView) }, winner: m.winner }));
  const awards = L.awards.map((a) => ({ season: a.season, final: a.final, award: a.award, gain: a.gain ?? null,
    hunt: a.hunt && huntName.has(a.hunt) ? { id: a.hunt, name: huntName.get(a.hunt), mine: mineH.has(a.hunt) } : null,
    member: a.member ? (sees.has(a.member) && name.has(a.member) ? { id: a.member, name: name.get(a.member) } : { id: null, name: null }) : null,
    deal: a.deal ? dealView(a.deal) : null }));
  return json({ season: g.year, rank_at: RANK_AT, me: row(me.id), list: list.sort(stagOrder), seasonList, hunts: huntRows, h2h, together,
    league: { hunts: leagueHunts, matches, awards } });
}

// Anyone can make an account: the first sign-in creates it. Someone an admin removed stays out.
async function signUp(env, email, name) {
  const find = () => env.DB.prepare("SELECT * FROM users WHERE email = ?").bind(email).first();
  const u = await find();
  if (u) return u.status === "active" ? u : null;
  const nm = name || email.split("@")[0];
  await admit(env, { email, name: nm, role: "member", invitedBy: null });
  await env.DB.prepare("UPDATE join_requests SET status = 'approved', decided_at = ? WHERE email = ? AND status = 'open'").bind(now(), email).run();
  await notify(env, { type: "changed", what: "members" });
  // Admins get an email for every new account.
  await emailAdmins(env, `Stag Hunt: new member, ${nm}`,
    `${nm} <${email}> just made a Stag Hunt account.\n\nSee everyone in Admin: https://staghunts.com/app#/admin`,
    mailKicker("New member") + mailTitle(escHtml(nm)) + mailNote(escHtml(email)) +
    mailBtn("https://staghunts.com/app#/admin", "Open Admin")).catch(() => {});
  return find();
}

// Anyone still waiting from before sign-up opened (a join request) is let in by the nightly job and told so.
// Nobody approves anyone (I15); a removed person stays out.
async function letInWaiting(env) {
  const { results } = await env.DB.prepare(
    "SELECT r.id, r.email, r.name FROM join_requests r WHERE r.status = 'open' AND NOT EXISTS (SELECT 1 FROM users u WHERE u.email = r.email AND u.status = 'removed') LIMIT 50").all();
  for (const r of results) {
    const name = r.name || r.email.split("@")[0];
    await env.DB.prepare("UPDATE join_requests SET status = 'approved', decided_at = ? WHERE id = ?").bind(now(), r.id).run();
    if (await env.DB.prepare("SELECT 1 FROM users WHERE email = ? AND status = 'active'").bind(r.email).first()) continue;   // already joined on their own
    await admit(env, { email: r.email, name, role: "member", invitedBy: null, keepName: true });
    await sendMail(env, r.email, `You're in, ${name}`,
      `You asked to join ${env.APP_NAME}. It's now open to everyone, so you're in.\n\nSign in with this email address, no password needed: https://staghunts.com/login\n\nBefore you see deals, you'll make a short investor statement.`,
      mailLayout(env.APP_NAME, mailTitle(`You're in, ${escHtml(name)}.`) +
        mailPara(`You asked to join ${escHtml(env.APP_NAME)}. It's now open to everyone, so you're in.`) +
        mailPara("Sign in with this email address, no password needed. Before you see deals, you'll make a short investor statement.", 8) +
        mailBtn("https://staghunts.com/login", "Sign in"), "", false));
  }
  if (results.length) await notify(env, { type: "changed", what: "members" });
}

// Creates an account (or brings back a past one with the same email). It joins no hunt: hunts are groups people choose.
async function admit(env, { email, name, role, invitedBy, keepName = false }) {
  const cohort = null;
  const existing = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
  if (existing) await env.DB.prepare(`UPDATE users SET status = 'active', name = ${keepName ? "COALESCE(name, ?)" : "?"}, role = ?, invited_by = ?, cohort = ? WHERE id = ?`)
    .bind(name, role, invitedBy, cohort, existing.id).run();
  // The cohort column is unused and left empty.
  else await insertRow(env, "users", { id: crypto.randomUUID(), email, created_at: now(), name, role, status: "active", invited_by: invitedBy }).run();
}

// Hunts
// Architecture, Phase 1. A hunt is a group that shares deals; one account can be in many.
// Joining and leaving are always the person's own choice (I8). A lead only manages settings.

const huntName = (v) => clean(v, 60) || bad("Give the hunt a name.");
const myRole = async (env, me, hunt) => (await env.DB.prepare("SELECT role FROM memberships WHERE person = ? AND hunt = ?").bind(me.id, hunt).first())?.role;

async function listHunts(env, me) {
  const [mine, invites] = await Promise.all([
    env.DB.prepare(`SELECT h.id, h.name, h.is_fund, m.role,
        (SELECT COUNT(*) FROM memberships x JOIN users xu ON xu.id = x.person WHERE x.hunt = h.id AND xu.status = 'active') AS members,
        (SELECT COUNT(*) FROM deals d WHERE d.home_hunt = h.id) AS deals
      FROM memberships m JOIN hunts h ON h.id = m.hunt WHERE m.person = ? ORDER BY m.joined_at, h.id`).bind(me.id).all(),
    env.DB.prepare(`SELECT h.id, h.name, COALESCE(u.name, u.email) AS invited_by,
        (SELECT COUNT(*) FROM memberships x JOIN users xu ON xu.id = x.person WHERE x.hunt = h.id AND xu.status = 'active') AS members
      FROM hunt_invites i JOIN hunts h ON h.id = i.hunt JOIN users u ON u.id = i.invited_by
      WHERE i.email = ? ORDER BY i.created_at DESC`).bind(me.email).all(),
  ]);
  return json({ hunts: mine.results, invites: invites.results });
}

// A new hunt, optionally with people picked on the share form (so someone with no hunt can pick
// who sees their deal). Picked people get an invite, never a membership: joining stays their choice (I8).
async function createHunt(request, env, me) {
  const b = await readJson(request);
  const name = huntName(b.name);
  const picked = Array.isArray(b.invite) ? [...new Set(b.invite.filter((x) => typeof x === "string" && /^[0-9a-f-]{36}$/.test(x) && x !== me.id))].slice(0, INVITES_PER_DAY) : [];
  const id = crypto.randomUUID(), t = now();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO hunts (id, name, created_at) VALUES (?, ?, ?)").bind(id, name, t),
    env.DB.prepare("INSERT INTO memberships (person, hunt, role, joined_at) VALUES (?, ?, 'lead', ?)").bind(me.id, id, t),
  ]);
  let invited = 0;
  for (const pid of picked) {
    const them = await env.DB.prepare("SELECT email FROM users WHERE id = ? AND status = 'active' AND role != 'observer' AND COALESCE(demo, 0) = COALESCE(?, 0)").bind(pid, me.demo ? 1 : 0).first();
    if (!them) continue;
    if (!(await allow(env, `invite:${me.id}`, INVITES_PER_DAY, 86400))) break;
    const r = await env.DB.prepare("INSERT OR IGNORE INTO hunt_invites (hunt, email, invited_by, created_at) VALUES (?, ?, ?, ?)").bind(id, them.email, me.id, t).run();
    if (r.meta.changes) { await sendHuntInvite(env, me, name, them.email); invited++; }
  }
  if (invited) await notify(env, { type: "changed", what: "hunts" });
  return json({ ok: true, id, invited });
}

// Invites look like a person writing, not a robot:
// the From name is "<inviter> via Stag Hunt", sent from INVITE_FROM (falls back to MAIL_FROM if that fails),
// replies go to INVITE_REPLY_TO (a real inbox; the inviter's own address is never shown, members see names,
// not emails), a List-Unsubscribe header, no pitch, and a line for people who don't know the inviter.
function inviteMailExtra(env, who) {
  const extra = { fromName: `${String(who).slice(0, 60)} via ${env.APP_NAME}` };
  if (env.INVITE_REPLY_TO) {
    extra.replyTo = env.INVITE_REPLY_TO;
    extra.headers = { "List-Unsubscribe": `<mailto:${env.INVITE_REPLY_TO}?subject=Unsubscribe%20from%20Stag%20Hunt%20invites>` };
  }
  return extra;
}
async function sendInvite(env, to, who, subject, text, html) {
  const extra = inviteMailExtra(env, who);
  if (env.INVITE_FROM && env.INVITE_FROM !== env.MAIL_FROM && await sendMail(env, to, subject, text, html, { ...extra, fromEmail: env.INVITE_FROM })) return true;
  return sendMail(env, to, subject, text, html, extra);
}

async function sendHuntInvite(env, me, huntName, email) {
  const who = me.name || me.email, link = `${RP_ORIGIN}/app#/hunts`;
  return sendInvite(env, email, who, `${who} invited you to ${huntName}`,
    `${who} invited you to join ${huntName}, a hunt on Stag Hunt. Joining is your choice.\n\n${link}\n\nIf you don't know ${who}, ignore this email.`,
    mailLayout(env.APP_NAME, mailKicker("Hunt invite") + mailTitle(escHtml(huntName)) +
      mailPara(`${escHtml(who)} invited you to join this hunt. Joining is your choice, and you can leave any time.`, 6) + mailBtn(link, "See the invite") +
      mailNote(`If you don't know ${escHtml(who)}, ignore this email.`)));
}

// To someone not on Stag Hunt yet: who invited them, to which hunt, and a link that makes their account.
// After sign-up the app opens Hunts, where the invite waits; joining stays their choice (I8).
function joinInviteMail(env, me, huntName, email) {
  const who = me.name || me.email, link = `${RP_ORIGIN}/login?invite=1&email=${encodeURIComponent(email)}`;
  return [`${who} invited you to ${huntName} on Stag Hunt`,
    `${who} invited you to join ${huntName}, a hunt on Stag Hunt.\n\nMake your free account with this email address, no password needed. The invite will be waiting:\n${link}\n\nIf you don't know ${who}, ignore this email.`,
    mailLayout(env.APP_NAME, mailKicker("You're invited") + mailTitle(escHtml(huntName)) +
      mailPara(`${escHtml(who)} invited you to join this hunt on Stag Hunt.`, 6) +
      mailBtn(link, "See the invite") +
      mailNote("Sign up with this email address, no password needed. The invite will be waiting.") +
      mailNote(`If you don't know ${escHtml(who)}, ignore this email.`), "", false)];
}
const sendJoinInvite = (env, me, huntName, email) => { const [subject, text, html] = joinInviteMail(env, me, huntName, email); return sendInvite(env, email, me.name || me.email, subject, text, html); };

async function getHunt(env, me, id) {
  const role = await myRole(env, me, id);
  if (!role) throw new HttpError(404, "not_found", "Hunt not found.");
  const [hunt, members, invites] = await Promise.all([
    env.DB.prepare("SELECT id, name, is_fund, created_at, (SELECT COUNT(*) FROM deals d WHERE d.home_hunt = hunts.id) AS deals FROM hunts WHERE id = ?").bind(id).first(),
    env.DB.prepare(`SELECT u.id, COALESCE(u.name, u.email) AS name, u.headline, m.role, m.joined_at
      FROM memberships m JOIN users u ON u.id = m.person WHERE m.hunt = ? AND u.status = 'active' ORDER BY m.joined_at, u.id`).bind(id).all(),
    env.DB.prepare(`SELECT i.email, i.created_at, (SELECT name FROM users u WHERE u.email = i.email AND u.status = 'active') AS name
      FROM hunt_invites i WHERE i.hunt = ? AND i.invited_by = ? ORDER BY i.created_at DESC`).bind(id, me.id).all(),   // you see only the invites you sent
  ]);
  return json({ hunt: { ...hunt, role }, members: members.results, invites: invites.results });
}

async function renameHunt(request, env, me, id) {
  if ((await myRole(env, me, id)) !== "lead") throw new HttpError(403, "forbidden", "Only a lead can rename the hunt.");
  await env.DB.prepare("UPDATE hunts SET name = ? WHERE id = ?").bind(huntName((await readJson(request)).name), id).run();
  await notify(env, { type: "changed", what: "hunts" });
  return json({ ok: true });
}

async function huntAction(request, env, me, id, action) {
  const hunt = await env.DB.prepare("SELECT id, name FROM hunts WHERE id = ?").bind(id).first();
  const role = hunt && await myRole(env, me, id);
  const invited = hunt && await env.DB.prepare("SELECT 1 FROM hunt_invites WHERE hunt = ? AND email = ?").bind(id, me.email).first();
  if (!hunt || (!role && !invited)) throw new HttpError(404, "not_found", "Hunt not found.");   // a hunt you aren't in or invited to doesn't exist to you
  const t = now();

  if (action === "invite" || action === "uninvite") {
    if (!role) throw new HttpError(403, "forbidden", "Only members of a hunt can invite to it.");
    const email = normalizeEmail((await readJson(request)).email);
    if (!email) bad("Enter a valid email.");
    if (action === "uninvite") {
      await env.DB.prepare("DELETE FROM hunt_invites WHERE hunt = ? AND email = ? AND invited_by = ?").bind(id, email, me.id).run();
      return json({ ok: true });
    }
    if (!(await allow(env, `invite:${me.id}`, INVITES_PER_DAY, 86400))) throw new HttpError(429, "rate_limited", "That's a lot of invites for one day. Send the rest tomorrow.");
    const them = await env.DB.prepare("SELECT id, name, role FROM users WHERE email = ? AND status = 'active'").bind(email).first();
    if (them && them.role === "observer") bad("Observers can't join hunts.");
    if (them && await env.DB.prepare("SELECT 1 FROM memberships WHERE person = ? AND hunt = ?").bind(them.id, id).first()) bad("They're already in this hunt.");
    const r = await env.DB.prepare("INSERT OR IGNORE INTO hunt_invites (hunt, email, invited_by, created_at) VALUES (?, ?, ?, ?)").bind(id, email, me.id, t).run();
    if (them && r.meta.changes) {
      await sendHuntInvite(env, me, hunt.name, email);
      await notify(env, { type: "changed", what: "hunts" });
    }
    // Someone not on Stag Hunt yet gets an email too, asking them to make an account,
    // with the hunt waiting for them once they do. Inviting the same email again sends it again.
    const sent = !them && await sendJoinInvite(env, me, hunt.name, email);
    return json({ ok: true, member: !!them, emailed: !!them ? !!r.meta.changes : sent });
  }

  if (action === "join" || action === "decline") {
    if (!invited) bad("That invite is gone.");
    if (me.role === "observer") throw new HttpError(403, "observer", "Observers can't join hunts.");
    await env.DB.batch([
      ...(action === "join" ? [env.DB.prepare("INSERT OR IGNORE INTO memberships (person, hunt, role, joined_at) VALUES (?, ?, 'member', ?)").bind(me.id, id, t)] : []),
      env.DB.prepare("DELETE FROM hunt_invites WHERE hunt = ? AND email = ?").bind(id, me.email),
    ]);
  }

  if (action === "leave") {
    if (!role) bad("You aren't in this hunt.");
    // The hunt outlives any one person: the longest-standing member leads if the last lead goes,
    // and an empty hunt with no deals is removed.
    await env.DB.batch([
      env.DB.prepare("DELETE FROM memberships WHERE person = ? AND hunt = ?").bind(me.id, id),
      env.DB.prepare(`UPDATE memberships SET role = 'lead' WHERE hunt = ?1 AND NOT EXISTS (SELECT 1 FROM memberships WHERE hunt = ?1 AND role = 'lead')
        AND person = (SELECT person FROM memberships WHERE hunt = ?1 ORDER BY joined_at, person LIMIT 1)`).bind(id),
      env.DB.prepare(`DELETE FROM hunts WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM memberships WHERE hunt = ?1)
        AND NOT EXISTS (SELECT 1 FROM deals WHERE home_hunt = ?1)`).bind(id),
    ]);
  }
  await notify(env, { type: "changed", what: "hunts" });
  return json({ ok: true });
}

// Public contact form: messages go to the admins by email; no address is published
async function contactUs(request, env) {
  const b = await readJson(request);
  if (b.website) return json({ ok: true });                       // honeypot: bots fill hidden fields
  const ip = clientIp(request);
  if (!(await allow(env, `contact:${ip}`, 5, 3600))) return json({ error: "rate_limited", message: "Too many messages. Please try again later." }, 429);
  const name = clean(b.name, 80), email = normalizeEmail(b.email), topic = clean(b.topic, 40) || "General", msg = clean(b.message, 3000);
  if (!name || !email) bad("Add your name and a valid email so we can reply.");
  if (!msg || msg.length < 5) bad("Write a short message.");
  await emailAdmins(env, `Stag Hunt contact: ${topic} from ${name}`,
    `From: ${name} <${email}>\nTopic: ${topic}\n\n${msg}\n\nReply to them at ${email}.`,
    mailKicker(`New message · ${escHtml(topic)}`) + mailTitle(escHtml(name)) + mailNote(escHtml(email)) +
    `<tr><td align="center" style="padding:0 0 16px;font:16px/1.65 Georgia,serif;color:#33382F;white-space:pre-wrap">${escHtml(msg)}</td></tr>` +
    mailBtn(`mailto:${encodeURIComponent(email)}`, "Reply"));
  return json({ ok: true });
}

// "Report a problem" (public/report.js), on every page. Goes to the admins by email; nothing is stored.
// A signed-in member sends from their account, so the reply address is theirs; anyone else may add an email.
async function reportProblem(request, env) {
  const b = await readJson(request);
  if (b.website) return json({ ok: true });                       // honeypot
  const ip = clientIp(request);
  if (!(await allow(env, `report:${ip}`, 10, 3600))) return json({ error: "rate_limited", message: "Too many reports. Please try again later." }, 429);
  const msg = clean(b.message, 3000);
  if (!msg || msg.length < 5) bad("Write a little more so we can help.");
  let kind = { broken: "Something's broken", change: "Change request", help: "Needs help" }[b.kind] || "Something's broken";
  const me = await currentUser(request, env);
  const email = me ? me.email : normalizeEmail(b.email);
  const who = me ? (me.name || me.email) : (email || "Someone not signed in");
  const page = clean(b.page, 500) || "unknown", screen = clean(b.screen, 20) || "", ua = clean(request.headers.get("user-agent"), 300) || "";
  const errors = Array.isArray(b.errors) ? b.errors.slice(0, 5).map((e) => clean(e, 200)).filter(Boolean) : [];
  let facts = [`Page: ${page}`, `From: ${who}${email && me ? ` <${email}>` : ""}${me ? " (signed in)" : ""}`, `Browser: ${ua}`, screen && `Screen: ${screen}`,
    errors.length && `Page errors:\n  ${errors.join("\n  ")}`].filter(Boolean).join("\n");
  const path = page.replace(/^https?:\/\/[^/]+/, "") || "/";
  const spoken = me && /^[0-9a-f-]{36}$/.test(String(b.help_call || "")) ? await helpCallTranscript(env, me, b.help_call) : null;
  if (spoken) {
    kind = "Spoken help";
    facts += `\nCall: ${Math.round(spoken.secs / 6) / 10} min, $${spoken.cost.toFixed(2)}${spoken.credits != null ? `, ${spoken.credits} credits` : ""}\n\nTranscript:\n${spoken.transcript}`;
  }
  // Phone ping (free): set the secret REPORT_NTFY_TOPIC and subscribe to that topic in the ntfy app. Off when unset.
  if (env.REPORT_NTFY_TOPIC) {
    try {
      await fetch(`https://ntfy.sh/${encodeURIComponent(env.REPORT_NTFY_TOPIC)}`, { method: "POST",
        headers: { Title: `Stag Hunt: ${kind}`, Tags: "triangular_flag_on_post", ...(email ? { Actions: `view, Reply, mailto:${email}` } : {}) },
        body: `${who} on ${path}\n\n${msg.slice(0, 1000)}` });
    } catch {}
  }
  const count = spoken ? (msg.match(/^\d+\. /gm) || []).length : 0;
  await emailAdmins(env, `Stag Hunt ${kind.toLowerCase()}: ${path}${count ? ` (${count} request${count === 1 ? "" : "s"})` : ""}`,
    `${msg}\n\n${facts}${email ? `\n\nReply to them at ${email}.` : "\n\nNo reply address given."}`,
    mailKicker(escHtml(kind)) + mailTitle(escHtml(who)) + mailNote(escHtml(page)) +
    `<tr><td align="center" style="padding:0 0 16px;font:16px/1.65 Georgia,serif;color:#33382F;white-space:pre-wrap">${escHtml(msg)}</td></tr>` +
    `<tr><td style="padding:0 0 16px;font:13px/1.5 Menlo,monospace;color:#6B6F7B;white-space:pre-wrap">${escHtml(facts)}</td></tr>` +
    (email ? mailBtn(`mailto:${encodeURIComponent(email)}`, "Reply") : ""));
  return json({ ok: true });
}

// Get help by voice: a signed-in member talks to the help agent (scripts/help-agent.mjs) instead of typing,
// then checks a list of requests drafted from the call and sends it like any report. The agent saves no audio,
// ElevenLabs deletes the transcript after 7 days, and the site keeps only each call's length, cost and hashed IP.
// Spending is capped by HELP_BUDGET_USD a month, apart from the interview budget; past it, only typing is offered.
const HELP_USD_PER_MIN = 0.21;     // measured on the /apply interviews (Dec 2026); used only if ElevenLabs doesn't report the cost
const HELP_HOLD_USD = 1.25;        // the most one call can cost: 5 minutes and 15 seconds at that rate, rounded up
const HELP_KINDS = { change: "Change", broken: "Broken", help: "Help" };
async function helpCallAvailable(env, me) {
  if (!me || !env.ELEVENLABS_API_KEY || !env.HELP_AGENT_ID) return false;
  const d = new Date(), monthStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000;
  const spent = (await env.DB.prepare(`SELECT COALESCE(SUM(CASE WHEN duration_secs IS NULL AND created_at < ?2 THEN 0.25 ELSE cost_usd END), 0) AS s
    FROM help_calls WHERE created_at >= ?1`).bind(monthStart, now() - 900).first()).s;
  return spent + HELP_HOLD_USD <= Number(env.HELP_BUDGET_USD || 0);
}
async function startHelpCall(request, env, ctx) {
  const me = await currentUser(request, env);
  if (!me) return json({ error: "signed_out", message: "Sign in to talk it through, or type it below." }, 401);
  const b = await readJson(request);
  if (!(await helpCallAvailable(env, me))) {
    if (env.ELEVENLABS_API_KEY && env.HELP_AGENT_ID) ctx.waitUntil(helpCallAlert(env));
    return json({ error: "unavailable", message: "Talking isn't available right now. Typing works the same." }, 503);
  }
  const ip = clientIp(request);
  if (!(await allow(env, `helpcall:${me.id}`, 3, 86400)) || !(await allow(env, `helpcall-ip:${ip}`, 2, 3600)))
    return json({ error: "rate_limited", message: "That's a lot of calls for now. Type it below, or try again later." }, 429);
  const agent = encodeURIComponent(env.HELP_AGENT_ID);
  const [r, t] = await Promise.all([elFetch(env, `/conversation/get-signed-url?agent_id=${agent}`), elFetch(env, `/conversation/token?agent_id=${agent}`)]);
  const { signed_url } = r.ok ? await r.json() : {};
  const { token } = t.ok ? await t.json().catch(() => ({})) : {};
  if (!signed_url) return json({ error: "unavailable", message: "Talking isn't available right now. Typing works the same." }, 503);
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO help_calls (id, user_id, ip_hash, cost_usd, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(id, me.id, await sha256("hc:" + ip), HELP_HOLD_USD, now()).run();
  const page = (clean(b.page, 300) || "").replace(/^https?:\/\/[^/]+/, "") || "unknown";
  return json({ id, signed_url, token: token || null, vars: { page } });
}
// The first time in a month the cap is reached, the admins get one email.
async function helpCallAlert(env) {
  const d = new Date();
  if (!(await allow(env, `hc-alert:${d.getUTCFullYear()}-${d.getUTCMonth() + 1}`, 1, 40 * 86400))) return;
  const reason = `This month's spoken help calls reached the $${Number(env.HELP_BUDGET_USD || 0)} budget set on the site, so Get help offers typing only until next month. To allow more, raise HELP_BUDGET_USD in wrangler.jsonc.`;
  await emailAdmins(env, "Stag Hunt: spoken help is paused for the month", reason, mailTitle("Spoken help is paused for the month") + mailPara(escHtml(reason)));
}
async function helpConversation(env, me, id, cid) {
  const row = await env.DB.prepare("SELECT * FROM help_calls WHERE id = ? AND user_id = ?").bind(id, me.id).first();
  if (!row || (cid && row.conversation_id && row.conversation_id !== cid)) throw new HttpError(404, "not_found", "That call isn't here.");
  if (cid && !row.conversation_id) {
    const r = await env.DB.prepare("UPDATE help_calls SET conversation_id = ? WHERE id = ? AND conversation_id IS NULL").bind(cid, id).run().catch(() => ({ meta: {} }));
    if (!r.meta.changes) throw new HttpError(404, "not_found", "That call isn't here.");
    row.conversation_id = cid;
  }
  if (!row.conversation_id) return null;
  const r = await elFetch(env, `/conversations/${row.conversation_id}`);
  const c = r.ok ? await r.json() : null;
  if (!c || c.agent_id !== env.HELP_AGENT_ID) return null;
  const secs = Number(c.metadata?.call_duration_secs) || 0;
  const cost = Number.isFinite(c.metadata?.cost_fiat) ? c.metadata.cost_fiat : (secs / 60) * HELP_USD_PER_MIN;
  const credits = Number.isFinite(c.metadata?.cost) ? Math.round(c.metadata.cost) : null;
  const lines = (c.transcript || []).filter((x) => x.message);
  return { c, secs, cost, credits,
    transcript: lines.map((x) => `${x.role === "agent" ? "Fireside" : "Member"}: ${x.message.trim()}`).join("\n"),
    said: lines.filter((x) => x.role === "user").map((x) => x.message).join(" ") };
}
const HELP_SYSTEM = `You read the transcript of a short call where a member of Stag Hunt, a website, told an AI helper what they want changed, what's broken, or where they're stuck.
Write each separate thing they raised as one request for the person who runs the site. Use only what the member said, close to their own words. Never add ideas, fixes or details they didn't give. Skip small talk and anything the helper said that the member didn't confirm.
For each request:
- kind: change (they want something different), broken (something doesn't work), or help (they're stuck or have a question).
- title: one short line saying what they want, starting with a verb where it fits.
- where: the page or part of the site, if they said; otherwise an empty string.
- what: what they want or what happened, in one or two plain sentences.
- why: why it matters to them, in their words, if they said; otherwise an empty string.
If they raised nothing the site could act on, return an empty list.`;
const HELP_SCHEMA = { type: "object", required: ["requests"], properties: { requests: { type: "array", items: {
  type: "object", additionalProperties: false, required: ["kind", "title", "where", "what", "why"],
  properties: { kind: { type: "string", enum: Object.keys(HELP_KINDS) }, title: { type: "string" }, where: { type: "string" }, what: { type: "string" }, why: { type: "string" } } } } } };
async function finishHelpCall(request, env, id) {
  const me = await currentUser(request, env);
  if (!me) throw new HttpError(401, "signed_out", "Sign in again to finish.");
  const cid = String((await readJson(request)).conversation_id || "");
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(cid)) bad("That call didn't connect.");
  const h = await helpConversation(env, me, id, cid);
  if (!h) throw new HttpError(404, "not_found", "That call isn't here.");
  if (!["done", "failed"].includes(h.c.status)) return json({ pending: true }, 202);
  await env.DB.prepare("UPDATE help_calls SET duration_secs = ?, cost_usd = ?, cost_credits = ? WHERE id = ?").bind(h.secs, h.cost, h.credits, id).run();
  if (h.said.length < 30) bad("We didn't hear enough to write anything down. Try again, or type it below.");
  if (!(await allow(env, `hc-draft:${id}`, 3, 86400))) bad("We couldn't write up the call. Please type it below.");
  let out;
  try { out = await claudeJson(env, { model: CLAUDE_DRAFT, system: HELP_SYSTEM, user: "Transcript:\n" + h.transcript.slice(0, REC_LIMIT), schema: HELP_SCHEMA, maxTokens: 4000 }); }
  catch (e) { if (e instanceof HttpError) throw e; throw new HttpError(502, "ai_failed", "The list didn't come through. Try again, or type it below."); }
  const reqs = (Array.isArray(out.requests) ? out.requests : []).filter((q) => HELP_KINDS[q?.kind] && clean(q.title, 200)).slice(0, 10);
  const text = reqs.map((q, i) => [`${i + 1}. ${HELP_KINDS[q.kind]}: ${clean(q.title, 200)}`,
    clean(q.where, 200) && `Where: ${clean(q.where, 200)}`, clean(q.what, 600) && `What: ${clean(q.what, 600)}`, clean(q.why, 400) && `Why: ${clean(q.why, 400)}`]
    .filter(Boolean).join("\n")).join("\n\n").slice(0, 3000);
  if (!text) bad("We didn't catch a request in that call. Try again, or type it below.");
  return json({ text });
}
// The call's transcript and cost, for the email, only for the member who made it
async function helpCallTranscript(env, me, id) {
  try { const h = await helpConversation(env, me, id, null); return h && h.transcript ? h : null; } catch { return null; }
}

// Stag Hunt Data price test
// The Data section of /pricing/ (#data) counts views. Everyone sees $250 (since Dec 10); 50 and 100 are still accepted so old rows read the same.
// Moved from $25 / $50 to $50 / $100. The first test's rows stay in price_test; this one is price_test_2.
// It stores only counts: which price was shown, and whether someone reserved a spot. No money moves.
// A reservation's email goes to the admins by email and is never stored. Results: GET /api/admin/price-test.

async function dataInterest(request, env) {
  const b = await readJson(request);
  if (b.website) return json({ ok: true });                       // honeypot
  const variant = ["50", "100", "250"].includes(b.variant) ? b.variant : null;   // 250 is the price shown now
  const event = b.event === "view" || b.event === "reserve" ? b.event : null;
  if (!variant || !event) bad("Something went wrong. Please reload the page.");
  const ip = clientIp(request);
  if (event === "view") {
    if (!(await allow(env, `dataview:${ip}`, 20, 3600))) return json({ ok: true });
  } else {
    if (!(await allow(env, `datares:${ip}`, 5, 3600))) return json({ error: "rate_limited", message: "Too many tries from here. Please try again later." }, 429);
    const email = normalizeEmail(b.email);
    if (!email) bad("Add a valid email.");
    await emailAdmins(env, `Stag Hunt Data: a founding spot reserved at $${variant} a month`,
      `${email} reserved a founding spot for Stag Hunt Data at $${variant} a month.\n\nNo money was taken. Reply to them at ${email}.`,
      mailKicker(`Stag Hunt Data · $${variant} a month`) + mailTitle("A founding spot reserved") + mailNote(escHtml(email)) +
      mailBtn(`mailto:${encodeURIComponent(email)}`, "Reply"));
  }
  await env.DB.prepare("INSERT INTO price_test_2 (variant, event, created_at) VALUES (?, ?, ?)").bind(variant, event, now()).run();
  return json({ ok: true });
}

// What is left of Stag Hunt Weekly
// The Weekly email and its /picks page are retired. Two things stay so nothing already sent breaks:
// the unsubscribe link in the emails, and the address Stripe calls.

async function newsletterUnsubscribe(env, url, method) {
  const t = String(url.searchParams.get("t") || "");
  if (/^[A-Za-z0-9_-]{43}$/.test(t)) await env.DB.prepare("UPDATE newsletter SET unsubscribed_at = COALESCE(unsubscribed_at, ?) WHERE token = ?").bind(now(), t).run();
  if (method === "POST") return json({ ok: true });              // one-click unsubscribe from the mail app
  return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Unsubscribed · Stag Hunt</title>
<body style="font:17px/1.6 Georgia,serif;color:#2E4A3A;background:#F7F2E7;max-width:520px;margin:80px auto;padding:0 20px;text-align:center">
<h1 style="font-weight:500">You're unsubscribed</h1><p>You won't get the Stag Hunt weekly email again.</p><p><a href="/" style="color:#2E4A3A">Back to Stag Hunt</a></p></body>`,
    { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

// Stripe calls this address after a payment. A paid Data first month is saved in
// data_locks and the admins get an email; a full refund marks it refunded. Every other event is acknowledged and ignored.
// Needs the secret STRIPE_WEBHOOK_SECRET (the endpoint's signing secret, whsec_...).
async function stripeVerify(body, header, secret) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(",").map((kv) => kv.split("=")).filter((a) => a.length === 2).map(([k, v]) => [k.trim(), v.trim()]));
  const sigs = header.split(",").filter((kv) => kv.trim().startsWith("v1=")).map((kv) => kv.trim().slice(3));
  const t = Number(parts.t);
  if (!t || !sigs.length || Math.abs(now() - t) > 300) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${body}`)));
  const hex = [...mac].map((x) => x.toString(16).padStart(2, "0")).join("");
  return sigs.some((s) => s.length === hex.length && [...s].reduce((d, c, i) => d | (c.charCodeAt(0) ^ hex.charCodeAt(i)), 0) === 0);
}
async function stripeWebhook(request, env) {
  const body = await request.text();
  const signed = await stripeVerify(body, request.headers.get("stripe-signature"), String(env.STRIPE_WEBHOOK_SECRET || "").trim());
  if (!signed) return json({ error: "bad_signature" }, 400);
  let ev; try { ev = JSON.parse(body); } catch { return json({ error: "bad_json" }, 400); }
  const d = dataLockEvent(ev);
  if (d && d.paid) {
    const x = d.paid;
    const r = await env.DB.prepare("INSERT OR IGNORE INTO data_locks (session_id, email, tier, amount, currency, payment_intent, customer, livemode, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(x.session_id, x.email, x.tier, x.amount, x.currency || "usd", x.payment_intent, x.customer, x.livemode ? 1 : 0, now()).run();
    if (r.meta && r.meta.changes) {
      const t = DATA_TIERS[x.tier].name, paid = "$" + (x.amount / 100).toLocaleString("en-US"), test = x.livemode ? "" : " (test mode)";
      await emailAdmins(env, `Stag Hunt Data: ${t} paid ${paid}${test}`,
        `${x.email} paid ${paid} for their first month of Stag Hunt Data (${t}, ${tierPrice(x.tier)} a month)${test}.\n\nMonthly billing starts when Data opens. Full refund any time before then. Refund in Stripe.`,
        mailKicker(`Stag Hunt Data · ${escHtml(t)}${test}`) + mailTitle(`First month paid: ${paid}`) + mailNote(escHtml(x.email)) +
        mailBtn(`mailto:${encodeURIComponent(x.email)}`, "Reply"));
    }
    return json({ ok: true, saved: "data_lock" });
  }
  if (d && d.refunded) {
    await env.DB.prepare("UPDATE data_locks SET refunded_at = COALESCE(refunded_at, ?) WHERE payment_intent = ?").bind(now(), d.refunded).run();
    return json({ ok: true, saved: "refund" });
  }
  return json({ ok: true, ignored: ev.type });
}

// Pay today to keep today's price. Sends the visitor to Stripe Checkout for their tier's first month.
async function dataCheckout(request, env, url) {
  const b = await readJson(request);
  if (b.website) return json({ ok: true });                       // honeypot
  const tier = Object.hasOwn(DATA_TIERS, b.tier) ? b.tier : null;
  if (!tier) bad("Pick a plan.");
  const email = normalizeEmail(b.email);
  if (!email) bad("Add a valid email.");
  if (!(await allow(env, `datapay:${clientIp(request)}`, 10, 3600))) return json({ error: "rate_limited", message: "Too many tries from here. Please try again later." }, 429);
  const key = String(env.STRIPE_CHECKOUT_KEY || "").trim();
  if (!key) return json({ error: "not_ready", message: "Payments aren't switched on yet. Email jonathan@staghunts.com and he'll hold your price." }, 503);
  try {
    return json({ url: await createDataCheckout(key, { tier, email, origin: url.origin }) });
  } catch (e) {
    console.error("data checkout", e && e.message);
    return json({ error: "stripe_error", message: "Stripe didn't answer. Please try again in a minute." }, 502);
  }
}

async function adminDataLocks(env) {
  const { results } = await env.DB.prepare("SELECT session_id, email, tier, amount, payment_intent, livemode, created_at, refunded_at FROM data_locks ORDER BY created_at DESC LIMIT 500").all();
  return json({ locks: results.map((r) => ({ ...r, tier_name: DATA_TIERS[r.tier] ? DATA_TIERS[r.tier].name : r.tier, livemode: !!r.livemode })) });
}

async function priceTestResults(env) {
  const { results } = await env.DB.prepare(
    "SELECT variant, SUM(event = 'view') AS views, SUM(event = 'reserve') AS reservations FROM price_test_2 GROUP BY variant ORDER BY variant").all();
  return json({ prices: results.map((r) => ({
    price: Number(r.variant), views: r.views, reservations: r.reservations,
    reserve_rate: r.views ? r.reservations / r.views : null,
    dollars_per_view: r.views ? (r.reservations * Number(r.variant)) / r.views : null,
  })) });
}

// Founder applications
// Founders apply at /apply. Applications sit in the members' Inbound pool.
// A member takes the call, then posts it as their own deal. Nothing reaches
// the Deals list without a member behind it.

// The founder's confirmed email, from the pass the page got by typing the emailed code (src/founder-pass.js).
const founderEmail = (request, env) => readPass(env.AUTH_SECRET, request.headers.get("x-founder-pass"), now());
const NEED_EMAIL = () => json({ error: "need_email", message: "Confirm your email first. We'll send you a 6-digit code." }, 401);

async function founderCode(request, env) {
  const b = await readJson(request), email = normalizeEmail(b.email), ip = clientIp(request);
  if (!email) bad("Add a valid email.");
  if (!(await allow(env, `fcode-ip:${ip}`, 6, 3600))) return json({ error: "rate_limited", message: "Too many codes from here. Try again in an hour." }, 429);
  if (!(await allow(env, `fcode:${email}`, 4, 86400))) return json({ error: "rate_limited", message: "We've sent this email several codes today. Use the newest one, or try again tomorrow." }, 429);
  const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000)), id = crypto.randomUUID();
  // The email also carries a button back to the page the founder
  // came from. The code rides in the part after #, which browsers never send to any server, and is used up on first use.
  const back = typeof b.back === "string" && /^\/apply\/(mine\/|\?firm=[a-z0-9-]{1,40})?$/.test(b.back) ? b.back : "/apply/";
  const link = `${RP_ORIGIN}${back}#fc=${id}.${code}`;
  await env.DB.prepare("INSERT INTO founder_codes (id, email, code_hash, created_at) VALUES (?, ?, ?, ?)")
    .bind(id, email, await sha256(env.AUTH_SECRET + ":founder:" + id + ":" + code), now()).run();
  await sendMail(env, email, `Your Stag Hunt code: ${code}`,
    `Your code to apply on Stag Hunt is ${code}. It works for 30 minutes.\n\nOr continue here: ${link}\n\nIf you didn't ask for it, ignore this email.\n\nStag Hunt`,
    emailShell(env.APP_NAME,
      mailTitle("Your code") +
      mailPara("Tap the button to continue your application, or type this code on the page. It works for 30 minutes.") +
      mailBtn(link, "Continue your application") +
      mailOr() +
      mailCode(code) +
      mailNote("If you didn't ask for it, ignore this email.", 0)));
  return json({ id });
}

async function founderVerify(request, env) {
  const b = await readJson(request);
  const id = /^[0-9a-f-]{36}$/.test(b.id || "") ? b.id : null, code = String(b.code || "").replace(/\D/g, "");
  if (!id || code.length !== 6) bad("Type the 6-digit code from the email.");
  const row = await env.DB.prepare("SELECT * FROM founder_codes WHERE id = ? AND created_at > ?").bind(id, now() - 1800).first();
  if (!row) return json({ error: "expired", message: "That code was already used, or it has expired. Ask for a new one." }, 410);
  const tried = await env.DB.prepare("UPDATE founder_codes SET tries = tries + 1 WHERE id = ? AND tries < 5 RETURNING tries").bind(id).first();
  if (!tried) { await env.DB.prepare("DELETE FROM founder_codes WHERE id = ?").bind(id).run(); return json({ error: "expired", message: "Too many tries. Ask for a new code." }, 410); }
  if (row.code_hash !== await sha256(env.AUTH_SECRET + ":founder:" + id + ":" + code)) return json({ error: "bad_code", message: "That code doesn't match. Check the email and try again." }, 400);
  await env.DB.prepare("DELETE FROM founder_codes WHERE id = ?").bind(id).run();
  return json({ pass: await makePass(env.AUTH_SECRET, row.email, now()), email: row.email });
}

// My applications.
// A founder signed in with the email code sees only their own applications, and only good news: sent, a member
// wants to talk, a call booked, shared with a hunt. No counts of who opened it. They can update links and round
// terms, or withdraw.
const FOUNDER_EDIT = { website: "url", deck_url: "url", video_url: "url", one_liner: 400, raise_amount: 80, valuation_cap: 80, min_check: 80, deadline: 40 };

async function founderApps(request, env) {
  const email = await founderEmail(request, env);
  if (!email) return NEED_EMAIL();
  // A co-founder who signs in here has joined; from now on members see their name on the application.
  await env.DB.prepare("UPDATE app_founders SET joined_at = ? WHERE email = ? AND joined_at IS NULL").bind(now(), email).run();
  const { results } = await env.DB.prepare(`SELECT a.id, a.company, a.founder_name, a.founder_email = ? AS lead,
      (SELECT json_group_array(json_object('name', f.name, 'email', f.email, 'joined', f.joined_at IS NOT NULL)) FROM app_founders f WHERE f.application_id = a.id) AS team, a.one_liner, a.website, a.deck_url, a.video_url, a.raise_amount, a.valuation_cap,
      a.min_check, a.deadline, a.status, a.created_at, a.firm_user_id IS NOT NULL AS firm, a.season, a.prev_id, a.what_changed,
      (SELECT json_group_array(json_object('body', u.body, 'created_at', u.created_at, 'fields', json(u.fields))) FROM (SELECT body, created_at, fields FROM app_updates WHERE application_id = a.id ORDER BY created_at) u) AS notes,
      (SELECT max(created_at) FROM app_updates WHERE application_id = a.id AND fields IS NOT NULL) AS last_update,
      (SELECT json_object('status', c.status, 'starts_at', c.starts_at, 'meet_url', c.meet_url, 'token', c.token)
         FROM founder_calls c WHERE c.application_id = a.id AND c.status IN ('offered','booked','other_times') ORDER BY c.created_at DESC LIMIT 1) AS call
    FROM applications a WHERE (a.founder_email = ? OR a.id IN (SELECT application_id FROM app_founders WHERE email = ?)) ORDER BY a.created_at DESC LIMIT 50`).bind(email, email, email).all();
  const season = seasonOf(now()), apps = results.map((a) => ({ ...a, season: a.season || seasonOf(a.created_at), firm: !!a.firm,
    call: a.call ? JSON.parse(a.call) : null, notes: JSON.parse(a.notes || "[]"), lead: !!a.lead,
    update_ok: !a.last_update || a.last_update <= now() - UPDATE_EVERY,
    team: JSON.parse(a.team || "[]").map((t) => ({ ...t, joined: !!t.joined, you: t.email === email })) }));
  // A company can apply again once the season has turned; only its newest application offers it.
  const seen = new Set();
  for (const a of apps) { const k = a.company.toLowerCase(); a.again = !seen.has(k) && !a.firm && a.season !== season && a.status !== "posted"; seen.add(k); }
  return json({ email, season, next: nextSeason(season), apps });
}

async function ownApp(request, env, id) {
  const email = await founderEmail(request, env);
  if (!email) return { res: NEED_EMAIL() };
  const a = await env.DB.prepare("SELECT a.*, i.conversation_id FROM applications a LEFT JOIN interviews i ON i.id = a.interview_id WHERE a.id = ? AND (a.founder_email = ? OR a.id IN (SELECT application_id FROM app_founders WHERE email = ?))").bind(id, email, email).first();
  if (!a) throw new HttpError(404, "not_found", "We couldn't find that application.");
  if (a.status === "posted") bad("A member has shared this as their deal, so it can't change here.");
  return { a, email, lead: a.founder_email === email };
}

async function founderEditApp(request, env, id) {
  const { a, res } = await ownApp(request, env, id); if (res) return res;
  const b = await readJson(request), set = [], vals = [];
  for (const [k, rule] of Object.entries(FOUNDER_EDIT)) {
    if (!(k in b)) continue;
    const v = rule === "url" ? cleanUrl(b[k]) : clean(b[k], rule);
    if (rule === "url" && v && !/^https:\/\//i.test(v)) bad("Links should start with https://");
    if (k === "one_liner" && !v) bad("Add what the company does.");
    if (k === "video_url" && !v && !a.interview_id) bad("Add a link to your one-minute video.");
    set.push(`${k} = ?`); vals.push(v);
  }
  if ("min_check" in b) { set.push("min_tier = ?"); vals.push(tierFromCheck(clean(b.min_check, 80))); }
  if (!set.length) bad("Nothing to change.");
  await env.DB.prepare(`UPDATE applications SET ${set.join(", ")} WHERE id = ?`).bind(...vals, id).run();
  await notify(env, { type: "changed", what: "inbound", id });
  return json({ ok: true });
}

// Everything the founder wrote, to fill the form when they apply again next season.
async function founderAppFull(request, env, id) {
  const email = await founderEmail(request, env);
  if (!email) return NEED_EMAIL();
  const a = await env.DB.prepare("SELECT a.* FROM applications a WHERE a.id = ? AND (a.founder_email = ? OR a.id IN (SELECT application_id FROM app_founders WHERE email = ?))").bind(id, email, email).first();
  if (!a) throw new HttpError(404, "not_found", "We couldn't find that application.");
  for (const k of ["claimed_by", "claimed_at", "deal_id", "status", "interview_id", "firm_user_id", "firm_consent_at", "min_tier", "created_at", "season", "prev_id", "what_changed", "founder_email"]) delete a[k];
  for (const k of ["technical", "repeat_founder"]) a[k] = a[k] === 1 ? "yes" : a[k] === 0 ? "no" : "";   // the form's yes/no picks
  return json({ application: a });
}

// A short progress note after applying ("Signed our first customer"). Members who can see the application see it.
async function founderNote(request, env, id) {
  const { a, res } = await ownApp(request, env, id); if (res) return res;
  if (!(await allow(env, `fnote:${id}`, 5, 86400))) bad("That's plenty of notes for today. Add more tomorrow.", "rate_limited");
  const body = clean((await readJson(request)).body, 600);
  if (!body) bad("Write a short note first.");
  await env.DB.prepare("INSERT INTO app_updates (id, application_id, body, created_at) VALUES (?, ?, ?, ?)").bind(crypto.randomUUID(), a.id, body, now()).run();
  await notify(env, { type: "changed", what: "inbound", id });
  return json({ ok: true });
}

// Anyone on the team can add a co-founder by email.
// The co-founder gets one email and joins by confirming their address on My applications, like the founder did.
// Members see a co-founder's name only once they've joined, so nobody can be listed on a company without knowing.
const MAX_COFOUNDERS = 5;
async function addCofounder(request, env, id) {
  const { a, res, email } = await ownApp(request, env, id); if (res) return res;
  const b = await readJson(request), name = clean(b.name, 80), to = normalizeEmail(b.email);
  if (!name || !to) bad("Add their name and a valid email.");
  if (to === a.founder_email || to === email) bad("That email is already on this application.");
  const n = await env.DB.prepare("SELECT count(*) AS n, sum(email = ?) AS here FROM app_founders WHERE application_id = ?").bind(to, id).first();
  if (n.here) bad("They're already on this application.");
  if (n.n >= MAX_COFOUNDERS) bad(`An application can list up to ${MAX_COFOUNDERS} co-founders.`);
  if (!(await allow(env, `cofound:${email}`, 10, 86400))) bad("That's plenty of invitations for today. Add more tomorrow.", "rate_limited");
  if (!(await allow(env, `cofound-to:${to}`, 3, 86400))) bad("We've already emailed that address today. Try again tomorrow.", "rate_limited");
  await env.DB.prepare("INSERT INTO app_founders (application_id, email, name, added_by, added_at) VALUES (?, ?, ?, ?, ?)").bind(id, to, name, email, now()).run();
  const who = (a.founder_email === email ? a.founder_name : (await env.DB.prepare("SELECT name FROM app_founders WHERE application_id = ? AND email = ?").bind(id, email).first())?.name) || "A co-founder";
  const link = `${RP_ORIGIN}/apply/mine/`;
  await sendMail(env, to, `${who} added you to ${a.company} on Stag Hunt`,
    `Hi ${name.split(" ")[0]},\n\n${who} added you as a co-founder on ${a.company}'s application to Stag Hunt. Confirm your email to see it and update it together. Once you do, members who read it can see you're on the team.\n\n${link}\n\nIf you don't know ${who}, ignore this email and you won't be listed.\n\nStag Hunt`,
    emailShell(env.APP_NAME,
      mailTitle(`You're on the team at ${escHtml(a.company)}`) +
      mailPara(`${escHtml(who)} added you as a co-founder on ${escHtml(a.company)}'s application to Stag Hunt. Confirm your email to see it and update it together. Once you do, members who read it can see you're on the team.`) +
      mailBtn(link, "See the application") +
      mailNote(`If you don't know ${escHtml(who)}, ignore this email and you won't be listed.`, 0)));
  return json({ ok: true });
}

// The founder who sent it can take anyone off; a co-founder can take themselves off.
async function removeCofounder(request, env, id) {
  const { a, res, email, lead } = await ownApp(request, env, id); if (res) return res;
  const who = normalizeEmail((await readJson(request)).email);
  if (!who) bad("Pick who to remove.");
  if (!lead && who !== email) bad(`Only ${a.founder_name}, who sent it, can remove other co-founders.`);
  await env.DB.prepare("DELETE FROM app_founders WHERE application_id = ? AND email = ?").bind(id, who).run();
  await notify(env, { type: "changed", what: "inbound", id });
  return json({ ok: true });
}

// Once a month a founder can send a short
// update in three parts. Members who can see the application see it there; the members who took the call, offered
// times or got it through their firm link also get it by email, with the founder as the reply address.
const UPDATE_EVERY = 25 * 86400;
async function founderUpdate(request, env, id, ctx) {
  const { a, res, email } = await ownApp(request, env, id); if (res) return res;
  const b = await readJson(request), fields = { better: clean(b.better, 500), numbers: clean(b.numbers, 300), need: clean(b.need, 300) };
  if (!fields.better) bad("Add what got better this month.");
  const last = await env.DB.prepare("SELECT max(created_at) AS t FROM app_updates WHERE application_id = ? AND fields IS NOT NULL").bind(id).first();
  if (last?.t && last.t > now() - UPDATE_EVERY) bad(`You sent an update on ${new Date(last.t * 1000).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/New_York" }) }. You can send the next one a month after that.`, "too_soon");
  const body = [fields.better, fields.numbers, fields.need].filter(Boolean).join(" · ").slice(0, 600);
  await env.DB.prepare("INSERT INTO app_updates (id, application_id, body, created_at, fields) VALUES (?, ?, ?, ?, ?)").bind(crypto.randomUUID(), id, body, now(), JSON.stringify(fields)).run();
  await notify(env, { type: "changed", what: "inbound", id });
  const { results } = await env.DB.prepare(`SELECT DISTINCT u.email, u.name FROM users u WHERE u.status = 'active' AND u.notify_deals = 1 AND u.demo = 0 AND u.id IN
      (SELECT claimed_by FROM applications WHERE id = ?1 UNION SELECT member_id FROM founder_calls WHERE application_id = ?1 UNION SELECT firm_user_id FROM applications WHERE id = ?1)`).bind(id).all();
  const from = (email === a.founder_email ? a.founder_name : (await env.DB.prepare("SELECT name FROM app_founders WHERE application_id = ? AND email = ?").bind(id, email).first())?.name) || a.founder_name;
  const part = (l, v) => (v ? mailKicker(escHtml(l)) + mailPara(escHtml(v)) : "");
  ctx.waitUntil(Promise.all(results.map((m) => sendMail(env, m.email, `${a.company}: monthly update from ${from}`,
    `${from} sent an update on ${a.company}.\n\nWhat got better: ${fields.better}${fields.numbers ? `\n\nThe numbers: ${fields.numbers}` : ""}${fields.need ? `\n\nWhat would help: ${fields.need}` : ""}\n\nReply to this email to reach ${from}.\n\n${appLink(id)}`,
    mailLayout(env.APP_NAME, mailTitle(escHtml(a.company)) + mailNote(`Monthly update from ${escHtml(from)}`) +
      part("What got better", fields.better) + part("The numbers", fields.numbers) + part("What would help", fields.need) +
      mailBtn(appLink(id), "Open the application") + mailNote(`Reply to this email to reach ${escHtml(from)}.`, 0)),
    { replyTo: email }).catch(() => {}))));
  return json({ ok: true, sent: results.length });
}

async function founderWithdraw(request, env, id) {
  const { a, res, lead } = await ownApp(request, env, id); if (res) return res;
  if (!lead) bad(`Only ${a.founder_name}, who sent it, can withdraw it.`);
  const booked = await env.DB.prepare("SELECT id FROM founder_calls WHERE application_id = ? AND status IN ('booking','booked')").bind(id).first();
  if (booked) bad("You have a call booked for this one. Cancel the call first, from the call page, then withdraw.");
  if (a.conversation_id) await elDeleteConv(env, a.conversation_id).catch(() => {});
  await env.DB.batch([
    env.DB.prepare("UPDATE founder_calls SET status = 'canceled', updated_at = ? WHERE application_id = ? AND status IN ('offered','other_times')").bind(now(), id),
    ...(a.interview_id ? [env.DB.prepare("UPDATE interviews SET transcript = NULL, fields = NULL, ip_hash = NULL, conversation_id = NULL WHERE id = ?").bind(a.interview_id)] : []),
    env.DB.prepare("DELETE FROM app_updates WHERE application_id = ?").bind(id),
    env.DB.prepare("DELETE FROM app_founders WHERE application_id = ?").bind(id),
    env.DB.prepare("DELETE FROM applications WHERE id = ?").bind(id),
  ]);
  await notify(env, { type: "changed", what: "inbound", id });
  return json({ ok: true });
}

async function applyFounder(request, env, ctx) {
  const b = await readJson(request);
  if (b.hp) return json({ ok: true });                            // honeypot
  const passEmail = await founderEmail(request, env);
  if (!passEmail) return NEED_EMAIL();
  b.founder_email = passEmail;                                    // the confirmed address, whatever the form says
  const ip = clientIp(request);
  if (!(await allow(env, `apply:${ip}`, 3, 3600))) return json({ error: "rate_limited", message: "Too many applications from here. Try again in an hour." }, 429);
  const a = {
    founder_name: clean(b.founder_name, 80), founder_email: normalizeEmail(b.founder_email), founder_link: cleanUrl(b.founder_link),
    why_you: clean(b.why_you, 1200),
    company: clean(b.company, 120), website: cleanUrl(b.website), sector: clean(b.sector, 80), one_liner: clean(b.one_liner, 400),
    end_state: clean(b.end_state, 300), flywheel: clean(b.flywheel, 600), next_goal: clean(b.next_goal, 300), blocker: clean(b.blocker, 300),
    customers: clean(b.customers, 400), traction: clean(b.traction, 400), acquisition: clean(b.acquisition, 400), competition: clean(b.competition, 400),
    round_type: ROUND_TYPES.includes(b.round_type) ? b.round_type : null,
    raise_amount: clean(b.raise_amount, 80), valuation_cap: clean(b.valuation_cap, 80), min_check: clean(b.min_check, 80), deadline: clean(b.deadline, 40),
    accredited_only: b.accredited_only ? 1 : 0, deck_url: cleanUrl(b.deck_url), video_url: cleanUrl(b.video_url), why_now: clean(b.why_now, 600), heard_from: clean(b.heard_from, 200),
    // The answers members filter on (migration 0039)
    stage: Object.hasOwn(STAGES, b.stage) ? b.stage : null, region: Object.hasOwn(REGIONS, b.region) ? b.region : null,
    revenue: Object.hasOwn(REVENUE_BANDS, b.revenue) ? b.revenue : null,
    technical: b.technical === "yes" ? 1 : b.technical === "no" ? 0 : null, repeat_founder: b.repeat_founder === "yes" ? 1 : b.repeat_founder === "no" ? 0 : null,
    years_in_field: Number.isInteger(+b.years_in_field) && +b.years_in_field >= 0 && +b.years_in_field <= 60 && String(b.years_in_field).trim() !== "" ? +b.years_in_field : null,
    school: clean(b.school, 120),
    // The cathedral, then the bricks (migration 0048). Optional; startup rounds only.
    specific_knowledge: clean(b.specific_knowledge, 600), team: clean(b.team, 400), vision: clean(b.vision, 400), milestones: clean(b.milestones, 400),
    biggest_risk: clean(b.biggest_risk, 300), burn: clean(b.burn, 80), raised_so_far: clean(b.raised_so_far, 300), round_buys: clean(b.round_buys, 700),
    price_reason: clean(b.price_reason, 400), committed: clean(b.committed, 300),
  };
  if (!STARTUP_ROUNDS.includes(b.round_type)) for (const k of STARTUP_DEPTH) a[k] = null;
  if (!a.founder_name || !a.founder_email) bad("Add your name and a valid email.");
  // Anyone raising private capital can apply. Startup questions are required only for startup rounds.
  if (!a.round_type) bad("Pick how you're raising.");
  const startupRaise = STARTUP_ROUNDS.includes(a.round_type);
  if (!a.why_you) bad(startupRaise ? "Say why you're the one to build this." : "Say why you're the right person for this.");
  if (!a.company || !a.one_liner) bad("Add the name and what it is.");
  if (startupRaise && (!a.customers || !a.traction || !a.acquisition || !a.competition)) bad("Answer the four questions under Where it is today. \"None yet\" is a fine answer.");
  if (startupRaise && !a.flywheel) bad("Say what gets harder to copy as you grow.");
  if (!a.next_goal || !a.blocker) bad("Answer what your next goal is and what's blocking it.");
  if (!a.why_now) bad("Add one line on why now.");
  if (!a.region) bad("Say where it's based.");
  if (startupRaise && (!a.stage || !a.revenue || a.technical == null || a.repeat_founder == null || a.years_in_field == null)) bad("Answer the questions about your team, stage and revenue.");
  // A founder who did the spoken interview doesn't need a video: members hear the recording
  const iv = /^[0-9a-f-]{36}$/.test(b.interview_id || "") ? await env.DB.prepare(
    "SELECT id FROM interviews i WHERE id = ? AND transcript IS NOT NULL AND NOT EXISTS (SELECT 1 FROM applications WHERE interview_id = i.id)").bind(b.interview_id).first() : null;
  a.interview_id = iv ? iv.id : null;
  a.min_tier = tierFromCheck(a.min_check);
  if (iv ? a.video_url && !/^https:\/\//i.test(a.video_url) : !a.video_url || !/^https:\/\//i.test(a.video_url)) bad("Add a link to your one-minute video.");
  if (a.deck_url && !/^https:\/\//i.test(a.deck_url)) bad("The deck link should start with https://");
  if (b.meets_standard !== true) bad("Confirm the company meets our standard.");
  // The three boxes at the top of /apply. (a) and (b) are required; (c), Stag Hunt Data, is optional.
  if (b.consent_sharing !== true || b.consent_standard !== true) bad(CONSENT_MISSING, "consent_missing");
  Object.assign(a, consentRow(b));
  // One application per company per Hunting Season (src/season.js), like a YC batch but with no deadline.
  a.season = seasonOf(now());
  const dup = await env.DB.prepare(`SELECT 1 FROM applications a WHERE (a.founder_email = ? OR a.id IN (SELECT application_id FROM app_founders WHERE email = ?)) AND lower(a.company) = lower(?) AND a.status != 'replaced' AND (a.season = ? OR (a.season IS NULL AND a.created_at > ?))`)
    .bind(a.founder_email, a.founder_email, a.company, a.season, now() - 90 * 86400).first();
  if (dup) bad(`You've already applied with ${a.company} this season. You can update it or add a note from your applications page, or apply again next season.`, "already_applied");
  // Applying again: the earlier application must be this founder's, and they say what's changed since.
  const prev = typeof b.prev_id === "string" && /^[0-9a-f-]{36}$/.test(b.prev_id)
    ? await env.DB.prepare("SELECT a.id, a.status, a.founder_name, a.founder_email FROM applications a WHERE a.id = ? AND (a.founder_email = ? OR a.id IN (SELECT application_id FROM app_founders WHERE email = ?))").bind(b.prev_id, a.founder_email, a.founder_email).first() : null;
  if (prev) { a.prev_id = prev.id; a.what_changed = clean(b.what_changed, 800); if (!a.what_changed) bad("Add what's changed since last time."); }
  // Each address gets at most two receipts a day, so the form can't be used to send mail to someone over and over.
  if (!(await allow(env, `apply-to:${a.founder_email}`, 2, 86400))) return json({ error: "rate_limited", message: "We already have applications from this email today. Try again tomorrow." }, 429);
  // Applied through a firm's link. The application goes to that firm only if the founder ticked the box.
  const firm = typeof b.firm === "string" && /^[a-z0-9-]{1,40}$/.test(b.firm)
    ? await env.DB.prepare("SELECT * FROM firm_links WHERE slug = ? AND approved_at IS NOT NULL").bind(b.firm).first() : null;
  // A firm link sends the application to that firm
  // alone. It never enters the shared Applications pool; the firm can take the call and share it as their own deal.
  if (firm && firm.deal_types === "startup" && !STARTUP_ROUNDS.includes(a.round_type))   // a startups-only firm (0050)
    bad(`${firm.name} backs startups only. Pick SAFE, convertible note or priced round.`);
  if (firm && b.firm_consent !== true) bad(`Tick the box to send it to ${firm.name}. To reach all Stag Hunt members instead, apply at staghunts.com/apply.`);
  // The free plan takes 25 a month through the link (src/firms.js); past that the founder can still apply to all members.
  const used = firm ? await firmUsed(env, firm.user_id) : 0;
  if (firm && isFull(firm, used)) bad(`${firm.name} has had all the applications its plan takes this month. Its link opens again on ${reopensOn(now())}. To reach all Stag Hunt members instead, apply at staghunts.com/apply.`, "firm_full");
  if (firm) { a.firm_user_id = firm.user_id; a.firm_consent_at = now(); }
  // end_state and flywheel are NOT NULL in the table (0015). The form no longer asks end_state; flywheel is optional for non-startup rounds.
  a.end_state ??= ""; a.flywheel ??= "";
  const appId = crypto.randomUUID();
  await insertRow(env, "applications", { id: appId, ...a, created_at: now() }).run();
  // The new season's application takes the earlier one's place in the pool, unless a member is already talking to them.
  if (prev && prev.status === "open") await env.DB.prepare("UPDATE applications SET status = 'replaced' WHERE id = ? AND status = 'open'").bind(prev.id).run();
  // Applying again keeps the team: last season's joined co-founders, and last season's lead if someone else sends it now.
  if (prev) await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO app_founders (application_id, email, name, added_by, added_at, joined_at) SELECT ?, email, name, added_by, ?, joined_at FROM app_founders WHERE application_id = ? AND joined_at IS NOT NULL AND email != ?").bind(appId, now(), prev.id, a.founder_email),
    ...(prev.founder_email !== a.founder_email ? [env.DB.prepare("INSERT OR IGNORE INTO app_founders (application_id, email, name, added_by, added_at, joined_at) VALUES (?, ?, ?, ?, ?, ?)").bind(appId, prev.founder_email, prev.founder_name, a.founder_email, now(), now())] : []),
  ]);
  if (a.firm_user_id) ctx.waitUntil(sendToFirm(env, firm, { id: appId, ...a }).catch((e) => console.error("firm send", e)));
  // This one used the firm's last free application this month: tell the firm once, so a full link is never a surprise.
  if (a.firm_user_id && firmLimit(firm) > 0 && used + 1 === firmLimit(firm)) ctx.waitUntil(firmFullMail(env, firm).catch((e) => console.error("firm full mail", e)));
  if (a.firm_user_id) {
    await sendMail(env, a.founder_email, `We got your application: ${a.company}`,
      `Hi ${a.founder_name.split(" ")[0]},\n\nWe got your application for ${a.company} and sent it to ${firm.name}, as you asked. Only ${firm.name} receives it. If they want to talk, they may email you to set up a call.\n\nStag Hunt`,
      emailShell(env.APP_NAME,
        mailTitle("We got your application") +
        mailPara(`Hi ${escHtml(a.founder_name.split(" ")[0])}. We got your application for <b>${escHtml(a.company)}</b> and sent it to ${escHtml(firm.name)}, as you asked. Only ${escHtml(firm.name)} receives it. If they want to talk, they may email you to set up a call.`)));
    await notify(env, { type: "changed", what: "inbound" });
    return json({ ok: true, firm: firm.name });
  }
  await sendMail(env, a.founder_email, `We got your application: ${a.company}`,
    `Hi ${a.founder_name.split(" ")[0]},\n\nWe got your application for ${a.company}.${a.firm_user_id ? ` As you asked, we also sent it to ${firm.name}.` : ""} Members whose check size fits your round can now read it. If one of them wants to talk, they may email you to set up a call.\n\nSee it, update it or withdraw it any time: ${RP_ORIGIN}/apply/mine/\n\nNo reply doesn't mean the company is bad, only that it didn't fit what members invest in. Stag Hunt doesn't invest; each member decides alone.\n\nStag Hunt`,
    emailShell(env.APP_NAME,
      mailTitle("We got your application") +
      mailPara(`Hi ${escHtml(a.founder_name.split(" ")[0])}. We got your application for <b>${escHtml(a.company)}</b>.${a.firm_user_id ? ` As you asked, we also sent it to ${escHtml(firm.name)}.` : ""} Members whose check size fits your round can now read it. If one of them wants to talk, they may email you to set up a call.`) +
      mailBtn(`${RP_ORIGIN}/apply/mine/`, "See your application") +
      mailNote("No reply doesn't mean the company is bad, only that it didn't fit what members invest in. Stag Hunt doesn't invest; each member decides alone.", 0)));
  await notify(env, { type: "changed", what: "inbound" });
  // Admins get an email for every founder application (company and sector; the rest is in Inbound).
  // If the founder did the spoken interview, the email carries its written transcript too.
  // Only sent applications reach here, so this matches the privacy page (admins can read sent transcripts).
  const said = a.interview_id ? await env.DB.prepare("SELECT transcript, duration_secs FROM interviews WHERE id = ?").bind(a.interview_id).first() : null;
  const mins = said?.duration_secs ? ` (${Math.max(1, Math.round(said.duration_secs / 60))} min)` : "";
  await emailAdmins(env, `Stag Hunt: founder application from ${a.company}`,
    `${a.founder_name} applied for ${a.company}${a.sector ? " (" + a.sector + ")" : ""}.\n\nOpen it: ${appLink(appId)}` +
      (said?.transcript ? `\n\nInterview transcript${mins}:\n\n${said.transcript}` : ""),
    mailKicker("Founder application") + mailTitle(escHtml(a.company)) + mailNote(escHtml(a.founder_name + (a.sector ? " · " + a.sector : ""))) +
    mailBtn(appLink(appId), "Open the application") +
    (said?.transcript ? `<tr><td style="padding-top:26px"></td></tr>` + mailKicker(`Interview transcript${mins}`) +
      `<tr><td align="left" style="padding:0 0 14px;font:15px/1.6 Georgia,serif;color:#33382F;text-align:left;white-space:pre-wrap">${escHtml(said.transcript)}</td></tr>` : "")).catch(() => {});
  return json({ ok: true });
}

const APP_SQL = `SELECT a.*, COALESCE(u.name, u.email) AS claimer_name FROM applications a LEFT JOIN users u ON u.id = a.claimed_by`;
// Founders apply to Stag Hunt, not to one hunt, so an application reaches every cleared member whose check size
// fits it (I16), and whoever took the call. The App Review demo sees none. Admins can open any, to remove spam.
// A checkbox and 30 days are cheap to fake, so applications also need the member to have
// shared at least one deal of their own. Admins follow their check size.
// A founder who ticked the box on a member's firm link sent it to that member, so it is always
// in their Applications, marked "Sent to you", with the founder's email (the founder agreed to send it).
// And only to them. A firm-link application stays out of everyone else's pool (admins can still open it by id).
const sentToMe = (me, a) => !!a.firm_user_id && a.firm_user_id === me.id && !!a.firm_consent_at;
const seesApp = (me, a) => a.claimed_by === me.id || sentToMe(me, a) || (!a.firm_user_id && !me.demo && cleared(me) && (me.hasShared || me.role === "admin") && (seesAll(me) || a.min_tier == null || a.min_tier <= me.tier));
async function listInbound(env, me) {
  const { results } = await env.DB.prepare(APP_SQL + " WHERE a.status IN ('open','claimed') ORDER BY a.created_at DESC").all();
  const mine = results.filter((a) => seesApp(me, a));
  const toMe = mine.some((a) => sentToMe(me, a));
  return json({ applications: mine.map(({ founder_email, firm_user_id, ...x }) => (sentToMe(me, { firm_user_id, ...x }) ? { ...x, founder_email, to_me: true } : x)),
    needs_share: !me.hasShared && me.role !== "admin" && !toMe });
}
async function getApplication(env, me, id) {
  const a = await env.DB.prepare(APP_SQL + " WHERE a.id = ?").bind(id).first();
  if (!a || (!seesApp(me, a) && me.role !== "admin")) throw new HttpError(404, "not_found", "Application not found.");
  const mine = a.claimed_by === me.id;
  // The season, the season they applied before (progress is the best signal), and their notes since.
  a.season ||= seasonOf(a.created_at);
  const before = a.prev_id ? await env.DB.prepare("SELECT season, created_at FROM applications WHERE id = ?").bind(a.prev_id).first() : null;
  if (before) a.prev_season = before.season || seasonOf(before.created_at);
  a.notes = (await env.DB.prepare("SELECT body, created_at, fields FROM app_updates WHERE application_id = ? ORDER BY created_at").bind(id).all()).results
    .map((n) => ({ ...n, fields: n.fields ? JSON.parse(n.fields) : null }));
  a.cofounders = (await env.DB.prepare("SELECT name FROM app_founders WHERE application_id = ? AND joined_at IS NOT NULL ORDER BY added_at").bind(id).all()).results.map((r) => r.name);
  a.to_me = sentToMe(me, a);
  if (!mine && !a.to_me && me.role !== "admin") delete a.founder_email;   // one member reaches out, not twelve
  delete a.firm_user_id;
  // The spoken interview (transcript and recording) is only for the member who took the call, and admins.
  if (a.interview_id && (mine || a.to_me || me.role === "admin")) a.interview = (await env.DB.prepare("SELECT transcript, duration_secs FROM interviews WHERE id = ?").bind(a.interview_id).first()) || null;
  else if (a.interview_id) a.pitched_aloud = true;
  // The call the member set up, for the member who took it and admins.
  if (mine || me.role === "admin") a.call = callView(await latestCall(env, id));
  const calendar_ready = !!(await calendarRow(env));
  return json({ application: a, mine, calendar_ready });
}
async function claimApplication(env, me, id, action) {
  const a = await env.DB.prepare("SELECT claimed_by, min_tier, firm_user_id, firm_consent_at FROM applications WHERE id = ?").bind(id).first();
  if (!a || (!seesApp(me, a) && me.role !== "admin")) throw new HttpError(404, "not_found", "Application not found.");
  const r = action === "claim"
    ? await env.DB.prepare("UPDATE applications SET status = 'claimed', claimed_by = ?, claimed_at = ? WHERE id = ? AND status = 'open'").bind(me.id, now(), id).run()
    : await env.DB.prepare("UPDATE applications SET status = 'open', claimed_by = NULL, claimed_at = NULL WHERE id = ? AND status = 'claimed' AND (claimed_by = ? OR ? = 'admin')").bind(id, me.id, me.role).run();
  if (!r.meta.changes) bad(action === "claim" ? "Another member already took this one." : "Only the member taking the call can let it go.");
  if (action === "release") await endCall(env, await latestCall(env, id), "canceled");   // the founder's link closes and any invite is canceled
  await notify(env, { type: "changed", what: "inbound", id });
  return json({ ok: true });
}

// Firm links
// See src/firms.js. One link per member account; it works once an admin approves it.

async function publicFirmLink(env, slug) {
  const f = await env.DB.prepare("SELECT * FROM firm_links WHERE slug = ? AND approved_at IS NOT NULL").bind(slug).first();
  if (!f) throw new HttpError(404, "not_found", "That firm link isn't active.");
  const full = isFull(f, await firmUsed(env, f.user_id));
  return json({ name: f.name, slug, deal_types: f.deal_types ? f.deal_types.split(",") : [], ...(full ? { full: true, reopens: reopensOn(now()) } : {}) });
}
// Applications a firm's link took this month (UTC), for the free plan's 25.
async function firmUsed(env, firmUserId) {
  return (await env.DB.prepare("SELECT COUNT(*) AS n FROM applications WHERE firm_user_id = ? AND created_at >= ?").bind(firmUserId, monthStart(now())).first()).n;
}
async function firmFullMail(env, firm) {
  const owner = await env.DB.prepare("SELECT email, name FROM users WHERE id = ?").bind(firm.user_id).first();
  if (!owner?.email) return;
  const n = firmLimit(firm), on = reopensOn(now());
  const text = `Your Stag Hunt firm link for ${firm.name} has taken ${n} applications this month, all your plan includes. Founders who open it now are asked to apply to all Stag Hunt members instead. It opens again on ${on}.\n\nTo take more, move to Growth: ${RP_ORIGIN}/pricing/#setup\n\nStag Hunt`;
  await sendMail(env, owner.email, `${firm.name}: ${n} applications this month`, text,
    emailShell(env.APP_NAME, mailTitle(`${n} applications this month`) +
      mailPara(`Your firm link for <b>${escHtml(firm.name)}</b> has taken ${n} applications this month, all your plan includes. Founders who open it now are asked to apply to all Stag Hunt members instead. It opens again on ${escHtml(on)}.`) +
      mailBtn(`${RP_ORIGIN}/pricing/#setup`, "See Growth")));
}
const firmView = (f) => f && { slug: f.slug, name: f.name, link: `${RP_ORIGIN}/f/${f.slug}`, webhook_host: f.webhook_host, approved: !!f.approved_at,
  deal_types: f.deal_types ? f.deal_types.split(",") : [], last_sent_at: f.last_sent_at, last_status: f.last_status, limit: firmLimit(f) };
async function getMyFirm(env, me) {
  const row = await env.DB.prepare("SELECT * FROM firm_links WHERE user_id = ?").bind(me.id).first();
  // An example of exactly what the webhook sends, so a firm can build its receiver before a real founder applies.
  const sample = { ...firmPayload({ ...SAMPLE_APP, firm_consent_at: now() }, row || { name: "Acme Ventures", slug: "acme-ventures" }, now()), test: true };
  const firm = firmView(row);
  if (firm) { firm.used = await firmUsed(env, me.id); firm.reopens = reopensOn(now()); }
  return json({ firm, sample });
}
async function saveMyFirm(request, env, me) {
  const b = await readJson(request);
  const name = clean(b.name, 80);
  if (!name) bad("Add your firm's name.");
  const slug = clean(b.slug, 40) ? String(b.slug).trim().toLowerCase() : slugify(name);
  const slugErr = checkSlug(slug); if (slugErr) bad(slugErr);
  const old = await env.DB.prepare("SELECT * FROM firm_links WHERE user_id = ?").bind(me.id).first();
  const taken = await env.DB.prepare("SELECT user_id FROM firm_links WHERE slug = ?").bind(slug).first();
  if (taken && taken.user_id !== me.id) bad("That link is taken. Try another.");
  // The webhook: a new address replaces the old one; "keep" leaves it; empty turns it off (email copies continue).
  let box = old ? old.webhook_box : null, host = old ? old.webhook_host : null;
  if (b.webhook_url !== undefined && b.webhook_url !== "keep") {
    const w = checkWebhook(b.webhook_url); if (w.error) bad(w.error);
    box = w.url ? await encryptToken(env.AUTH_SECRET, w.url) : null; host = w.host;
  }
  // A new name or link needs an admin's look again, so nobody can switch an approved link to pose as someone else.
  const approved = old && old.name === name && old.slug === slug ? old.approved_at : null;
  // What the firm invests in. Not part of the identity check, so changing it keeps the approval.
  const deals = b.deal_types === undefined ? (old ? old.deal_types : null) : cleanDealTypes(b.deal_types);
  await env.DB.prepare(`INSERT INTO firm_links (user_id, slug, name, webhook_box, webhook_host, approved_at, created_at, updated_at, deal_types) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7, ?8)
    ON CONFLICT(user_id) DO UPDATE SET slug = ?2, name = ?3, webhook_box = ?4, webhook_host = ?5, approved_at = ?6, updated_at = ?7, deal_types = ?8`)
    .bind(me.id, slug, name, box, host, approved, now(), deals).run();
  if (!approved) await emailAdmins(env, `Stag Hunt: firm link to approve, ${name}`,
    `${me.name || me.email} (${me.email}) set up a firm link for ${name}: ${RP_ORIGIN}/f/${slug}\n\nCheck they really work there, then approve it in Admin: ${RP_ORIGIN}/app#/admin`,
    mailKicker("Firm link") + mailTitle(escHtml(name)) + mailNote(escHtml(`${me.name || me.email} · ${RP_ORIGIN}/f/${slug}`)) +
    mailPara("Check they really work there before approving, so nobody can pose as a real firm.") +
    mailBtn(`${RP_ORIGIN}/app#/admin`, "Open Admin")).catch(() => {});
  return getMyFirm(env, me);
}
async function testMyFirm(env, me) {
  const f = await env.DB.prepare("SELECT * FROM firm_links WHERE user_id = ?").bind(me.id).first();
  if (!f || !f.webhook_box) bad("Add a webhook address first.");
  if (!(await allow(env, `firm-test:${me.id}`, 10, 3600))) bad("That's a lot of tests. Try again in an hour.");
  const r = await postToWebhook(fetch, await decryptToken(env.AUTH_SECRET, f.webhook_box), { ...firmPayload({ ...SAMPLE_APP, firm_consent_at: now() }, f, now()), test: true });
  await env.DB.prepare("UPDATE firm_links SET last_status = ? WHERE user_id = ?").bind(`test ${r.status}`, me.id).run();
  return json({ ok: r.ok, status: r.status });
}
// The founder said yes: the webhook (if set) and an email to the person who made the link.
async function sendToFirm(env, firm, app) {
  const t = now(), payload = firmPayload(app, firm, t);
  let status = "email only";
  if (firm.webhook_box) status = (await postToWebhook(fetch, await decryptToken(env.AUTH_SECRET, firm.webhook_box), payload)).status;
  const owner = await env.DB.prepare("SELECT email, name FROM users WHERE id = ?").bind(firm.user_id).first();
  if (owner && owner.email) {
    const rows = [["Founder", `${payload.founder_name} <${payload.founder_email}>`], ["LinkedIn or site", payload.founder_link], ["Company", payload.company_name],
      ["Website", payload.company_website], ["What it does", payload.one_liner], ["Space", payload.sector], ["Round", [payload.round_type, payload.raise_amount, payload.valuation_cap].filter(Boolean).join(", ")],
      ["Smallest check", payload.min_check], ["Closes", payload.deadline], ["Deck", payload.deck_url], ["Video", payload.video_url], ["Why them", payload.why_you], ["Why now", payload.why_now],
      ["Customers", payload.customers], ["Numbers", payload.traction]].filter(([, v]) => v);
    await sendMail(env, owner.email, `New founder through your link: ${payload.company_name}`,
      `${payload.founder_name} applied through ${payload.firm_link} and asked us to send it to ${firm.name}.\n\n` + rows.map(([k, v]) => `${k}: ${v}`).join("\n") + `\n\nWebhook: ${status}.\n\nStag Hunt`,
      emailShell(env.APP_NAME, mailKicker(`Through your link`) + mailTitle(escHtml(payload.company_name)) +
        mailPara(`${escHtml(payload.founder_name)} applied through your link and asked us to send it to ${escHtml(firm.name)}.`) +
        rows.map(([k, v]) => mailNote(`<b>${escHtml(k)}:</b> ${escHtml(v)}`)).join("") + mailNote(`Webhook: ${escHtml(status)}.`, 0))).catch(() => {});
  }
  await env.DB.batch([
    env.DB.prepare("UPDATE applications SET firm_sent_at = ? WHERE id = ?").bind(t, app.id),
    env.DB.prepare("UPDATE firm_links SET last_sent_at = ?, last_status = ? WHERE user_id = ?").bind(t, status, firm.user_id),
  ]);
}
async function adminFirms(env) {
  const { results } = await env.DB.prepare(`SELECT f.user_id, f.slug, f.name, f.webhook_host, f.approved_at, f.created_at, f.last_sent_at, f.last_status, u.name AS owner_name, u.email AS owner_email,
    f.monthly_limit, (SELECT COUNT(*) FROM applications a WHERE a.firm_user_id = f.user_id) AS sent,
    (SELECT COUNT(*) FROM applications a WHERE a.firm_user_id = f.user_id AND a.created_at >= ?) AS month FROM firm_links f LEFT JOIN users u ON u.id = f.user_id ORDER BY f.approved_at IS NOT NULL, f.created_at DESC`).bind(monthStart(now())).all();
  return json({ firms: results.map((f) => ({ ...f, limit: firmLimit(f) })) });
}

// Founder calls
// The member who took an application's call offers a few times. The founder picks one on a private link
// (/call/#<token>), and Stag Hunt's own "Stag Hunt calls" Google calendar makes the event with a Meet link
// and invites both of them. Google sends the invites, the reminders and any cancellation.
// One Google account is connected once by an admin (/api/admin/calendar/connect). Its refresh token is
// kept encrypted with AUTH_SECRET (src/founder-calls.js), so the monthly backup never holds a usable token.

const ACTIVE_CALL = ["offered", "booking", "booked"];
const appLink = (id) => `${RP_ORIGIN}/app#/inbound/${id}`;
const callLink = (token) => `${RP_ORIGIN}/call/#${token}`;
const GCAL_REDIRECT = "https://staghunts.com/api/auth/google/callback";   // the same address as Google sign-in, so nothing new to register
let gcalCache = null;   // { token, until }

async function calendarRow(env) {
  try { return await env.DB.prepare("SELECT * FROM calendar_link WHERE id = 1").first(); } catch { return null; }
}

async function gcal(env, method, path, body) {
  const row = await calendarRow(env);
  if (!row) throw new HttpError(503, "calendar_off", "Calls aren't connected to Google Calendar yet.");
  if (!gcalCache || gcalCache.until < Date.now() || gcalCache.box !== row.refresh_box) {
    const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID.trim(), client_secret: String(env.GOOGLE_CLIENT_SECRET).trim(),
        refresh_token: await decryptToken(env.AUTH_SECRET, row.refresh_box), grant_type: "refresh_token" }) });
    const tok = await r.json().catch(() => ({}));
    if (!r.ok || !tok.access_token) { console.error("gcal token", r.status, tok.error); throw new HttpError(502, "calendar_failed", "Google Calendar didn't answer. Try again in a moment."); }
    gcalCache = { token: tok.access_token, until: Date.now() + (Number(tok.expires_in) || 3600) * 1000 - 120000, box: row.refresh_box };
  }
  const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(row.calendar_id)}${path}`, {
    method, headers: { Authorization: `Bearer ${gcalCache.token}`, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (method === "DELETE" && (r.status === 204 || r.status === 404 || r.status === 410)) return null;
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { console.error("gcal", method, path.split("?")[0], r.status, data.error && data.error.message); throw new HttpError(502, "calendar_failed", "Google Calendar didn't answer. Try again in a moment."); }
  return data;
}

// Connect the calendar: an admin signs in with Google and allows "make secondary calendars and manage their events".
async function calendarStart(env) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.AUTH_SECRET) bad("Google isn't set up on this site.");
  const state = randomToken(), verifier = randomToken() + randomToken();
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const q = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID.trim(), redirect_uri: GCAL_REDIRECT, response_type: "code",
    scope: `openid email ${GCAL_SCOPE}`, state, code_challenge: challenge, code_challenge_method: "S256",
    access_type: "offline", prompt: "consent select_account", include_granted_scopes: "false",
  });
  return json({ url: "https://accounts.google.com/o/oauth2/v2/auth?" + q }, 200, {
    "Set-Cookie": `sh_gc=${state}.${verifier}; Path=/api/auth/google; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
  });
}

async function calendarCallback(request, env, url) {
  const clear = { "Set-Cookie": "sh_gc=; Path=/api/auth/google; HttpOnly; Secure; SameSite=Lax; Max-Age=0" };
  const done = (ok) => redirectTo(`/app#/inbound?calendar=${ok ? "connected" : "failed"}`, clear);
  const [state, verifier] = String(getCookie(request, "sh_gc") || "").split(".");
  if (!state || !verifier || url.searchParams.get("state") !== state || !url.searchParams.get("code")) return done(false);
  const me = await currentUser(request, env);
  if (!me || me.role !== "admin") return done(false);
  try {
    const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code: url.searchParams.get("code"), client_id: env.GOOGLE_CLIENT_ID.trim(), client_secret: String(env.GOOGLE_CLIENT_SECRET).trim(),
        redirect_uri: GCAL_REDIRECT, grant_type: "authorization_code", code_verifier: verifier }) });
    const tok = await r.json();
    if (!r.ok || !tok.refresh_token || !String(tok.scope || "").includes(GCAL_SCOPE)) throw new Error(tok.error || "no refresh token or scope");
    let email = null;
    try { email = JSON.parse(atob(tok.id_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).email || null; } catch {}
    // A new "Stag Hunt calls" calendar under that account, unless this account already has one here.
    const old = await calendarRow(env);
    let calendarId = old && old.email === email ? old.calendar_id : null;
    if (!calendarId) {
      const c = await fetch("https://www.googleapis.com/calendar/v3/calendars", { method: "POST",
        headers: { Authorization: `Bearer ${tok.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ summary: CALENDAR_NAME, description: "Founder calls set up through staghunts.com.", timeZone: "America/New_York" }) });
      const cal = await c.json();
      if (!c.ok || !cal.id) throw new Error((cal.error && cal.error.message) || "calendar not made");
      calendarId = cal.id;
    }
    await env.DB.prepare(`INSERT INTO calendar_link (id, email, calendar_id, refresh_box, connected_by, connected_at) VALUES (1, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET email = excluded.email, calendar_id = excluded.calendar_id, refresh_box = excluded.refresh_box,
        connected_by = excluded.connected_by, connected_at = excluded.connected_at`)
      .bind(email, calendarId, await encryptToken(env.AUTH_SECRET, tok.refresh_token), me.id, now()).run();
    gcalCache = null;
    return done(true);
  } catch (e) { console.error("calendar connect", e && e.message); return done(false); }
}

async function latestCall(env, appId) {
  try { return await env.DB.prepare("SELECT * FROM founder_calls WHERE application_id = ? ORDER BY created_at DESC LIMIT 1").bind(appId).first(); } catch { return null; }
}
function callView(c) {
  if (!c) return null;
  const slots = JSON.parse(c.slots || "[]");
  const expired = c.status === "offered" && !openSlots(slots, now()).length;
  return { status: expired ? "expired" : c.status, slots, minutes: c.minutes, starts_at: c.starts_at, meet_url: c.meet_url, founder_note: c.founder_note, sent_at: c.created_at };
}

// Close a call: cancel its Google event (Google emails both guests) and mark it.
async function endCall(env, c, status) {
  if (!c || !ACTIVE_CALL.includes(c.status)) return false;
  if (c.event_id) { try { await gcal(env, "DELETE", `/events/${encodeURIComponent(c.event_id)}?sendUpdates=all`); } catch (e) { console.error("gcal cancel", e && e.message); } }
  await env.DB.prepare("UPDATE founder_calls SET status = ?, updated_at = ? WHERE id = ?").bind(status, now(), c.id).run();
  return true;
}

// The member who took the call offers times. The founder gets one email with a link to pick.
async function offerCall(request, env, me, id) {
  if (me.demo) bad("The App Review account is a demo and can't set up calls.");
  const a = await env.DB.prepare("SELECT * FROM applications WHERE id = ?").bind(id).first();
  if (!a || a.status !== "claimed" || a.claimed_by !== me.id) bad("Take the call on this application first.");
  if (!(await calendarRow(env))) bad("Calls aren't connected to Google Calendar yet. Email the founder for now.");
  if (!(await allow(env, `calloffer:${me.id}`, 20, 86400))) bad("That's a lot of calls for one day. Try again tomorrow.", "rate_limited");
  const b = await readJson(request);
  const slots = checkSlots(b.slots, now());
  if (typeof slots === "string") bad(slots);
  const minutes = CALL_MINUTES.includes(Number(b.minutes)) ? Number(b.minutes) : 30;
  await endCall(env, await latestCall(env, id), "canceled");   // new times replace any earlier offer or booking
  const t = now(), c = { id: crypto.randomUUID(), token: randomToken() };
  await env.DB.prepare(`INSERT INTO founder_calls (id, application_id, member_id, token, slots, minutes, member_tz, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'offered', ?, ?)`).bind(c.id, id, me.id, c.token, JSON.stringify(slots), minutes, validZone(b.tz), t, t).run();
  // A founder's reply reaches the member who offered.
  const sent = await sendMail(env, a.founder_email, ...founderOfferMail(env, a, me, minutes, c.token), me.email ? { replyTo: me.email } : {});
  await notify(env, { type: "changed", what: "inbound", id });
  return json({ ok: true, emailed: sent });
}

async function memberCancelCall(env, me, id) {
  const a = await env.DB.prepare("SELECT claimed_by, founder_email, founder_name, company FROM applications WHERE id = ?").bind(id).first();
  if (!a || (a.claimed_by !== me.id && me.role !== "admin")) bad("Only the member taking the call can cancel it.");
  const c = await latestCall(env, id);
  if (!(await endCall(env, c, "canceled"))) bad("There's no call to cancel.");
  await notify(env, { type: "changed", what: "inbound", id });
  return json({ ok: true });
}

const CALL_SQL = `SELECT c.*, a.company, a.founder_name, a.founder_email, a.status AS app_status, COALESCE(u.name, '') AS member_name, u.email AS member_email
  FROM founder_calls c JOIN applications a ON a.id = c.application_id JOIN users u ON u.id = c.member_id`;
const memberShown = (c) => String(c.member_name || "").trim() || "A Stag Hunt investor";

// What the founder's page shows. No emails, no ids.
async function getFounderCall(env, token) {
  const c = await env.DB.prepare(CALL_SQL + " WHERE c.token = ?").bind(token).first().catch(() => null);
  if (!c) throw new HttpError(404, "not_found", "This link isn't valid. Copy the whole link from the email and open it again.");
  const v = callView(c);
  return json({ status: v.status, company: c.company, founder: firstName({ name: c.founder_name }), member: memberShown(c),
    minutes: c.minutes, slots: openSlots(v.slots, now()), starts_at: c.starts_at, meet_url: v.status === "booked" ? c.meet_url : null });
}

async function founderCallAction(request, env, token, action) {
  if (!(await allow(env, `callact:${token.slice(0, 16)}`, 20, 3600))) bad("Too many tries. Wait a little and try again.", "rate_limited");
  const c = await env.DB.prepare(CALL_SQL + " WHERE c.token = ?").bind(token).first().catch(() => null);
  if (!c) throw new HttpError(404, "not_found", "This link isn't valid.");
  const b = await readJson(request);
  const t = now(), mTz = c.member_tz || "America/New_York";
  if (action === "pick") {
    if (c.status === "booked") bad("This call is already booked. Check your email for the invite.");
    if (c.status !== "offered") bad("These times are no longer open.");
    const slots = JSON.parse(c.slots), err = checkPick(slots, b.slot, t);
    if (err) bad(err);
    const start = Number(b.slot);
    const lock = await env.DB.prepare("UPDATE founder_calls SET status = 'booking', updated_at = ? WHERE id = ? AND status = 'offered'").bind(t, c.id).run();
    if (!lock.meta.changes) bad("This call is already being booked. Refresh the page.");
    let ev;
    try {
      ev = await gcal(env, "POST", "/events?conferenceDataVersion=1&sendUpdates=all", eventBody({ id: c.id, start, minutes: c.minutes, company: c.company,
        founderName: c.founder_name, founderEmail: c.founder_email, memberName: memberShown(c), memberEmail: c.member_email }));
    } catch (e) {
      await env.DB.prepare("UPDATE founder_calls SET status = 'offered', updated_at = ? WHERE id = ?").bind(now(), c.id).run();
      throw new HttpError(502, "calendar_failed", "We couldn't make the calendar invite just now. Try again in a moment.");
    }
    const meet = meetLink(ev);
    await env.DB.prepare("UPDATE founder_calls SET status = 'booked', starts_at = ?, meet_url = ?, event_id = ?, updated_at = ? WHERE id = ?")
      .bind(start, meet, ev.id, now(), c.id).run();
    await sendMail(env, c.member_email, ...memberBookedMail(env, c, start, meet, mTz));
    await notify(env, { type: "changed", what: "inbound", id: c.application_id });
    return json({ ok: true, starts_at: start, meet_url: meet });
  }
  if (action === "other") {
    if (c.status !== "offered") bad("These times are no longer open.");
    const note = clean(b.note, 600);
    await env.DB.prepare("UPDATE founder_calls SET status = 'other_times', founder_note = ?, updated_at = ? WHERE id = ? AND status = 'offered'").bind(note, t, c.id).run();
    await sendMail(env, c.member_email, ...memberOtherTimesMail(env, c, note));
    await notify(env, { type: "changed", what: "inbound", id: c.application_id });
    return json({ ok: true });
  }
  if (action === "cancel") {
    if (!(await endCall(env, c, "canceled"))) bad("There's no call to cancel.");
    await sendMail(env, c.member_email, ...memberCanceledMail(env, c));
    await notify(env, { type: "changed", what: "inbound", id: c.application_id });
    return json({ ok: true });
  }
  bad("Unknown action.");
}

// The day after a booked call, ask the member once whether to share it (the daily cron).
async function askAfterCalls(env) {
  const t = now();
  const { results } = await env.DB.prepare(CALL_SQL + ` WHERE c.status = 'booked' AND c.starts_at + c.minutes * 60 < ? AND c.after_asked_at IS NULL LIMIT 50`)
    .bind(t).all().catch(() => ({ results: [] }));
  for (const c of results) {
    await env.DB.prepare("UPDATE founder_calls SET status = 'held', after_asked_at = ?, updated_at = ? WHERE id = ?").bind(t, t, c.id).run();
    if (c.app_status === "claimed") await sendMail(env, c.member_email, ...afterCallMail(env, c));
  }
}

// The five founder-call emails
function founderOfferMail(env, a, me, minutes, token) {
  const first = firstName({ name: a.founder_name }), member = String(me.name || "").trim() || "A Stag Hunt investor", link = callLink(token);
  return [`${member} from Stag Hunt would like to talk`,
    `${first ? `${first}, ` : ""}${member}, an investor in Stag Hunt, read your application for ${a.company} and would like a ${minutes}-minute call.\n\nPick a time that works: ${link}\n\nOnce you pick, Google Calendar sends you both an invite with a Google Meet link. If none of the times work, you can say so on the same page. You can also reply to this email to reach ${member}.`,
    mailLayout(env.APP_NAME,
      mailKicker(`${first ? `${escHtml(first)}, ` : ""}an investor would like to talk`) + mailTitle(escHtml(a.company)) +
      mailPara(`${escHtml(member)}, an investor in Stag Hunt, read your application and would like a ${minutes}-minute call.`, 6) +
      mailBtn(link, "Pick a time") +
      mailNote(`Once you pick, Google Calendar sends you both an invite with a Google Meet link. If none of the times work, you can say so on the same page. You can also reply to this email to reach ${escHtml(member)}.`),
      "", false)];
}
function memberBookedMail(env, c, start, meet, tz) {
  const f = firstName({ name: c.founder_name }) || c.founder_name, t = when(start, tz), hi = firstName({ name: c.member_name });
  return [`${f} picked a time: ${t}`,
    `${hi ? `${hi}, ` : ""}${c.founder_name} (${c.company}) picked ${t} for your call.\n\n${meet ? `Google Meet: ${meet}\n\n` : ""}The calendar invite is in your email.\n\n${appLink(c.application_id)}`,
    mailLayout(env.APP_NAME,
      mailKicker(`${escHtml(f)} picked a time`) + mailTitle(escHtml(c.company)) + mailPara(escHtml(t), 6) +
      (meet ? mailBtn(meet, "Google Meet") : "") + mailNote("The calendar invite is in your email."), "", false)];
}
function memberOtherTimesMail(env, c, note) {
  const f = firstName({ name: c.founder_name }) || c.founder_name, link = appLink(c.application_id);
  return [`${f} asked for other times`,
    `None of the times you offered work for ${c.founder_name} (${c.company}).${note ? `\n\nTheir note: "${note}"` : ""}\n\nSend new times: ${link}`,
    mailLayout(env.APP_NAME,
      mailKicker(`${escHtml(f)} asked for other times`) + mailTitle(escHtml(c.company)) +
      (note ? mailPara(`&ldquo;${escHtml(note)}&rdquo;`, 6) : "") + mailBtn(link, "Send new times"), "", false)];
}
function memberCanceledMail(env, c) {
  const f = firstName({ name: c.founder_name }) || c.founder_name, link = appLink(c.application_id);
  return [`${f} canceled the call`,
    `${c.founder_name} canceled the call about ${c.company}. Google Calendar has removed the invite.\n\nYou can offer new times from the application: ${link}`,
    mailLayout(env.APP_NAME,
      mailKicker(`${escHtml(f)} canceled the call`) + mailTitle(escHtml(c.company)) +
      mailPara("Google Calendar has removed the invite. You can offer new times from the application.", 6) + mailBtn(link, "Open the application"), "", false)];
}
function afterCallMail(env, c) {
  const f = firstName({ name: c.founder_name }) || c.founder_name, link = `${RP_ORIGIN}/app#/deals/new?from=${c.application_id}`;
  return [`How was the call with ${f}?`,
    `If ${c.company} fits what you'd back, you can share it as your deal. Members in your hunt may then say yes or no.\n\nShare it: ${link}\n\nIf it isn't a fit, you can let someone else take it from the application: ${appLink(c.application_id)}`,
    mailLayout(env.APP_NAME,
      mailKicker(`How was the call with ${escHtml(f)}?`) + mailTitle(escHtml(c.company)) +
      mailPara(`If it fits what you'd back, you can share it as your deal. Members in your hunt may then say yes or no.`, 6) +
      mailBtn(link, "Share as my deal") + mailNote(`Not a fit? You can let someone else take it from <a href="${appLink(c.application_id)}" style="color:${M_NAVY}">the application</a>.`), "", false)];
}


async function editMember(request, env, me, id) {
  const b = await readJson(request);
  const target = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(id).first();
  if (!target) throw new HttpError(404, "not_found", "Member not found.");
  if (b.status === "removed") {
    if (target.id === me.id) bad("You can't remove yourself.");
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET status = 'removed' WHERE id = ?").bind(id),
      env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id),
      env.DB.prepare("DELETE FROM api_keys WHERE user_id = ?").bind(id),
    ]);
    try { await hub(env).fetch("https://hub/kick", { method: "POST", body: JSON.stringify({ user_id: id }) }); } catch {}
  }
  // Two roles only: one admin, and members. Roles are not changed from the app.
  await notify(env, { type: "changed", what: "members" });
  return json({ ok: true });
}

// Deals

// Framework Phase 2 (I6): a deal is visible only in its home hunt, and in hunts it was shared with.
// Admins follow the same rule as every member, with one exception: a deal that carries
// a report, because the Terms promise every report a look within 24 hours. Observers are unchanged.
// Sharing a deal to another hunt is built but off (env.SHARING = "on" turns it on): it waits for the lawyer.
let SHARING = false;
const safeId = (v) => String(v).replace(/[^0-9a-zA-Z-]/g, "");
const huntsOf = async (env, id) => new Set((await env.DB.prepare("SELECT hunt FROM memberships WHERE person = ?").bind(id).all()).results.map((r) => r.hunt));
const sharedTo = async (env, id) => new Set((await env.DB.prepare(`SELECT x.deal FROM deal_shares x JOIN memberships m ON m.hunt = x.hunt
  WHERE m.person = ? AND x.founder_ok_at IS NOT NULL`).bind(id).all()).results.map((r) => r.deal));
async function withHunts(env, u) {
  SHARING = env.SHARING === "on";
  u.hunts = await huntsOf(env, u.id);
  u.shared = SHARING ? await sharedTo(env, u.id) : new Set();
  // Founder applications open only to members who have shared a deal (seesApp).
  u.hasShared = !!(await env.DB.prepare("SELECT 1 FROM deals WHERE poster_id = ? LIMIT 1").bind(u.id).first());
  return u;
}
const REPORTED_SQL = `EXISTS (SELECT 1 FROM reports r WHERE (r.kind = 'deal' AND r.target_id = d.id)
  OR (r.kind IN ('call', 'investment') AND r.target_id LIKE d.id || ':%')
  OR (r.kind = 'update' AND r.target_id IN (SELECT id FROM deal_updates WHERE deal_id = d.id)))`;
const inHunt = (me, d) => d.poster_id === me.id
  || (me.hunts instanceof Set && me.hunts.has(d.home_hunt))
  || (me.shared instanceof Set && me.shared.has(d.id))
  || (me.role === "admin" && !!d.reported);
const inHuntSql = (me) => {
  const id = safeId(me.id);
  return `(d.poster_id = '${id}' OR d.home_hunt IN (SELECT hunt FROM memberships WHERE person = '${id}')`
    + (SHARING ? ` OR d.id IN (SELECT x.deal FROM deal_shares x JOIN memberships xm ON xm.hunt = x.hunt WHERE xm.person = '${id}' AND x.founder_ok_at IS NOT NULL)` : "")
    + (me.role === "admin" ? ` OR ${REPORTED_SQL}` : "") + ")";
};
// Fields the access rule needs but members never see
const bare = ({ reported, ...d }) => d;

const DEAL_LIST_SQL = `
  SELECT d.*, COALESCE(u.name, u.email) AS poster_name, (SELECT name FROM hunts h WHERE h.id = d.home_hunt) AS hunt_name,
    (SELECT COUNT(*) FROM scores s WHERE s.deal_id = d.id) AS score_count,
    (SELECT AVG(total) FROM scores s WHERE s.deal_id = d.id) AS avg_total,
    (SELECT COUNT(*) FROM scores s WHERE s.deal_id = d.id AND s.yes = 1) AS yes_count,
    (SELECT COUNT(*) FROM investments i WHERE i.deal_id = d.id) AS investor_count,
    (SELECT COALESCE(SUM(amount_cents),0) FROM investments i WHERE i.deal_id = d.id) AS invested_cents,
    ${REPORTED_SQL} AS reported
  FROM deals d JOIN users u ON u.id = d.poster_id`;

// Check-size tiers. A member sees deals whose smallest check is at or below their tier.
// Observers and members who haven't picked a tier see every check size; posters always see their own.
// Admins follow their own check size like any member.
const INVOLVEMENT = ["silent", "advice", "hands_on"];
const tierLabel = (t) => {             // $500, $7.5k, $25k, $12,345, $1.5M
  const n = Number(t);
  if (n >= 1e6 && n % 1e5 === 0) return `$${n / 1e6}M`;
  if (n >= 1e3 && n % 100 === 0) return `$${n / 1e3}k`;
  return "$" + n.toLocaleString("en-US");
};
// Any amount in dollars: "25000", "$25,000", "25k", "1.5M". Whole dollars from $1 to $10 billion.
function dollars(v) {
  const m = String(v ?? "").replace(/[,\s]/g, "").match(/^\$?(\d+(?:\.\d+)?)(k|thousand|m|mm|million)?$/i);
  if (!m) return null;
  const n = Math.round(Number(m[1]) * ({ k: 1e3, thousand: 1e3, m: 1e6, mm: 1e6, million: 1e6 }[(m[2] || "").toLowerCase()] || 1));
  return n >= 1 && n <= 1e10 ? n : null;
}
// Deals go only to cleared accounts (I16): an investor statement saying they're accredited and will keep deals
// confidential, and, for accounts made after sign-up opened, 30 days since that statement. The wait follows the
// SEC's no-action letters on online platforms (Lamp Technologies, Citizen VC): a relationship before any offering.
const OPEN_SIGNUP_AT = 1795118886;          // Accounts from before were approved by hand
const DEAL_WAIT = 30 * 86400;
const dealsOpenAt = (u) => (u.role === "admin" || u.demo ? 0 : !u.accredited || u.accredited === "none" ? null
  : u.created_at < OPEN_SIGNUP_AT ? 0 : (u.statement_at || now()) + DEAL_WAIT);
const cleared = (u) => { const t = dealsOpenAt(u); return t !== null && t <= now(); };
const clearedSql = () => `(role = 'admin' OR demo = 1 OR (accredited IS NOT NULL AND accredited != 'none' AND (created_at < ${OPEN_SIGNUP_AT} OR statement_at <= ${now() - DEAL_WAIT})))`;
function notCleared(me) {
  const t = dealsOpenAt(me);
  throw new HttpError(403, "not_cleared", t !== null ? `Deals open for you on ${longDate(t)}, 30 days after your investor statement.`
    : me.accredited === "none" ? "Deals are only for accredited investors. You can still bring deals." : "Fill in your investor statement to see deals.");
}
const longDate = (t) => new Date(t * 1000).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" });

const seesAll = (me) => me.role === "observer" || !me.tier;
const fits = (me, d) => d.poster_id === me.id || (cleared(me) && (seesAll(me) || d.min_tier == null || d.min_tier <= me.tier) && inHunt(me, d));
// The same rule as SQL, for queries with a LIMIT (deals table aliased as d; me.id is a server-made id)
const fitsSql = (me) => {
  const mine = `d.poster_id = '${safeId(me.id)}'`;
  if (!cleared(me)) return `(${mine})`;
  const size = seesAll(me) ? "1" : `(d.min_tier IS NULL OR d.min_tier <= ${Number(me.tier)})`;
  return `(${mine} OR (${size} AND ${inHuntSql(me)}))`;
};

// The investor statement (I16). Its exact wording is stored with every statement, so changing it means a new version.
const STATEMENT = {
  version: "2026-11-19b",
  bases: {
    income: "My income was over $200,000 in each of the last two years ($300,000 together with a spouse or partner), and I expect the same this year.",
    net_worth: "My net worth is over $1 million, alone or with a spouse or partner, not counting my home.",
    license: "I hold a Series 7, 65 or 82 license in good standing.",
    entity: "I'm investing through an entity with over $5 million in assets, or one whose owners are all accredited investors.",
    none: "None of these. I'm not an accredited investor.",
  },
  promises: [
    "I'm at least 18.",
    "I'll keep every deal, founder and term I see here confidential. I won't forward, post or share them outside Stag Hunt.",
    "I understand Stag Hunt is not a broker, adviser or funding portal, gives no investment advice, and never holds money. Each company decides who may invest and checks it under its own documents.",
    "What I've said is true, and I'll update it here if it changes.",
    "I agree to the house rules, the Terms of Service and the Privacy Policy.",
  ],
};

// The first step of joining: a name, and optionally the largest check they'd write
async function saveBasics(request, env, me) {
  const b = await readJson(request);
  const name = clean(b.name, 80);
  if (!name) bad("Add your name.");
  if (String(b.tier ?? "").trim() && !dollars(b.tier)) bad("Check size should be an amount, like 25,000.");
  await env.DB.prepare("UPDATE users SET name = ?, tier = ? WHERE id = ?").bind(name, dollars(b.tier), me.id).run();
  await notify(env, { type: "changed", what: "members" });
  return json({ ok: true, user: publicUser(await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(me.id).first()) });
}

async function makeStatement(request, env, me) {
  const b = await readJson(request);
  if (!Object.hasOwn(STATEMENT.bases, b.basis)) bad("Pick the line that fits you.");
  if (!Array.isArray(b.agree) || !STATEMENT.promises.every((_, i) => b.agree[i] === true)) bad("Tick every box to go on.");
  const t = now(), yes = b.basis !== "none";
  await env.DB.batch([
    env.DB.prepare("INSERT INTO investor_statements (user_id, version, basis, wording, at) VALUES (?, ?, ?, ?, ?)")
      .bind(me.id, STATEMENT.version, b.basis, JSON.stringify({ basis: STATEMENT.bases[b.basis], promises: STATEMENT.promises }), t),
    // The 30-day wait starts at the first statement that says accredited
    env.DB.prepare("UPDATE users SET accredited = ?, statement_at = CASE WHEN statement_at IS NULL AND ? THEN ? ELSE statement_at END, terms_accepted_at = ? WHERE id = ?")
      .bind(b.basis, yes ? 1 : 0, t, t, me.id),
  ]);
  const u = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(me.id).first();
  return json({ ok: true, user: publicUser(u) });
}

// Outcome check-ins. Six months after a deal is shared, and every six months after while nobody has said how
// it turned out, the member who shared it gets one email asking. Their answer goes through the usual outcome rule:
// it counts once a second member confirms it or it links a public source.
const ASK_EVERY = 182 * 86400;
async function askOutcomes(env) {
  const t = now();
  const { results } = await env.DB.prepare(`SELECT d.id, d.company, u.email, u.name FROM deals d JOIN users u ON u.id = d.poster_id
    WHERE d.outcome IS NULL AND d.pending_outcome IS NULL AND d.created_at <= ?1 AND (d.outcome_asked_at IS NULL OR d.outcome_asked_at <= ?1)
      AND u.status = 'active' AND COALESCE(u.demo, 0) = 0 AND d.home_hunt != ?2
    ORDER BY d.created_at LIMIT 50`).bind(t - ASK_EVERY, SAMPLE_HUNT).all();
  for (const d of results) {
    await env.DB.prepare("UPDATE deals SET outcome_asked_at = ? WHERE id = ?").bind(t, d.id).run();
    await sendMail(env, d.email, ...outcomeAskMail(env, d));
  }
}
function outcomeAskMail(env, d) {
  const link = dealLink(d.id), first = firstName(d), hi = first ? `${first}, ` : "";
  return [`How is ${d.company} doing?`,
    `${hi}you shared ${d.company} in Stag Hunt a while ago. You can say how it's going on the deal page: broke out, on track, struggling or shut down.\n\n${link}`,
    mailLayout(env.APP_NAME,
      mailKicker(`${escHtml(hi)}a quick question`) + mailTitle(`How is ${escHtml(d.company)} doing?`) +
      mailPara(`You shared it in Stag Hunt a while ago. You can say how it's going on the deal page: broke out, on track, struggling or shut down.`, 6) +
      mailBtn(link, "Say how it's going"))];
}

// Judge alone: a member sees others' calls only after making their own,
// once a deal is past the scoring stage, or if they can't call it (observers, and whoever brought it).
const SCORING = ["reviewing", "founder_call"];
function hideScores(d, me, scored) {
  if (me.role === "observer" || d.poster_id === me.id || !SCORING.includes(d.status) || scored.has(d.id)) return { ...d, scores_hidden: false };
  return { ...d, avg_total: null, yes_count: null, scores_hidden: true };
}
async function myScored(env, me) {
  const r = await env.DB.prepare("SELECT deal_id FROM scores WHERE member_id = ?").bind(me.id).all();
  return new Set(r.results.map((x) => x.deal_id));
}

async function listDeals(env, me) {
  const { results } = await env.DB.prepare(DEAL_LIST_SQL + " ORDER BY d.created_at DESC").all();
  const [scored, blocked] = await Promise.all([myScored(env, me), blockedIds(env, me)]);
  return json({ deals: results.filter((d) => fits(me, d) && !blocked.has(d.poster_id)).map((d) => ({ ...hideScores(bare(d), me, scored), i_scored: scored.has(d.id) })) });
}

// The company's own place to invest. Secure links only: members may follow it to sign and send money.
function investUrl(v) {
  if (!clean(v, 300)) return null;
  const u = cleanUrl(v);
  if (!u || !u.startsWith("https://")) bad("The invest link needs to be a secure link, starting with https://");
  return u;
}

// The founder facts members filter on, the same on applications and deals.
const yesNo = (v) => v === "yes" || v === 1 || v === true ? 1 : v === "no" || v === 0 || v === false ? 0 : null;
const yearsIn = (v) => String(v ?? "").trim() !== "" && Number.isInteger(+v) && +v >= 0 && +v <= 60 ? +v : null;
function dealFields(b, partial = false) {
  const f = {
    company: clean(b.company, 120),
    website: cleanUrl(b.website),
    invest_url: investUrl(b.invest_url),
    sector: clean(b.sector, 80),
    sector_key: Object.hasOwn(SECTORS, b.sector_key) ? b.sector_key : null,
    stage: Object.hasOwn(STAGES, b.stage) ? b.stage : null,
    region: Object.hasOwn(REGIONS, b.region) ? b.region : null,
    one_liner: clean(b.one_liner, 400),
    round_type: ROUND_TYPES.includes(b.round_type) || OLD_ROUND_TYPES.includes(b.round_type) ? b.round_type : null,
    raise_amount: clean(b.raise_amount, 80),
    room_left: clean(b.room_left, 80),
    valuation_cap: clean(b.valuation_cap, 80),
    discount: clean(b.discount, 80),
    min_tier: dollars(b.min_tier),
    min_check: clean(b.min_check, 80),
    deadline: clean(b.deadline, 40),
    accredited_only: b.accredited_only ? 1 : 0,
    how_found: clean(b.how_found, 1000),
    why_now: clean(b.why_now, 600),
    disclosure: clean(b.disclosure, 600),
    end_state: clean(b.end_state, 300),
    flywheel: clean(b.flywheel, 300),
    next_goal: clean(b.next_goal, 300),
    blocker: clean(b.blocker, 300),
    customers: clean(b.customers, 400),
    traction: clean(b.traction, 400),
    acquisition: clean(b.acquisition, 400),
    competition: clean(b.competition, 400),
    round_public: b.round_public ? 1 : 0,
    materials: cleanMaterials(b.materials),
    revenue: Object.hasOwn(REVENUE_BANDS, b.revenue) ? b.revenue : null,
    technical: yesNo(b.technical), repeat_founder: yesNo(b.repeat_founder), years_in_field: yearsIn(b.years_in_field),
    school: clean(b.school, 120),
  };
  if (!partial) {
    if (!f.company) bad("Company name is required.");
    if (!f.one_liner) bad("Say what the company does.");
    if (!f.round_type) bad("Pick the type of deal.");
    if (!f.how_found) bad("Say how you know the people behind it.");
    if (!f.why_now) bad("Add one line on why now.");
    if (!f.min_tier) bad("Add the smallest check the founder takes, like $25,000.");
    if (!f.sector_key) bad("Pick the company's space.");
    const startup = STARTUP_ROUNDS.includes(f.round_type);
    if (startup && !f.stage) bad("Pick the company's stage.");
    if (!f.region) bad("Pick where the company is based.");
    if (startup && (!f.revenue || f.technical == null || f.repeat_founder == null || f.years_in_field == null)) bad("Answer the questions about the founders and revenue.");
  }
  if (f.sector_key && !f.sector) f.sector = SECTORS[f.sector_key];
  if (f.min_tier) f.min_check = tierLabel(f.min_tier);
  return f;
}

const MATERIAL_LABELS = ["Founder video", "Pitch deck", "Demo", "Data room", "Founder's link", "Memo", "My notes", "Other"];
function cleanMaterials(list) {
  if (!Array.isArray(list)) return null;
  const out = [];
  for (const m of list.slice(0, 6)) {
    const url = cleanUrl(m && m.url);
    if (!url || !/^https:\/\//i.test(url)) continue;
    const label = MATERIAL_LABELS.includes(m.label) ? m.label : (clean(m && m.label, 40) || "Link");
    out.push({ label, url });
  }
  return out.length ? JSON.stringify(out) : null;
}

// A member's call on a deal: would you invest, yes or no, with one line on why,
// and whether you've already met them (a yes from someone who has counts for more).
// The ten questions behind every check are optional: all ten (0-10, total out of 100) or none.
const SCORE_KEYS = ["team", "problem", "product", "market", "moat", "money", "growth", "retention", "timing", "endgame"];
function scoreFields(b) {
  if (b.yes !== true && b.yes !== false) bad("Say yes or no: would you invest?");
  if (b.met !== true && b.met !== false) bad("Say whether you've met the founders.");
  const s = { yes: b.yes ? 1 : 0, met: b.met ? 1 : 0, why: clean(b.why, 300), total: null,
    pass_reason: !b.yes && Object.hasOwn(PASS_REASONS, b.pass_reason) ? b.pass_reason : null };
  if (!s.why) bad("Add one line on why.");
  const given = SCORE_KEYS.filter((k) => b[k] !== undefined && b[k] !== null && b[k] !== "");
  if (given.length && given.length < SCORE_KEYS.length) bad("Score all ten questions, or leave them all empty.");
  for (const k of SCORE_KEYS) {
    s[k] = null; s[k + "_why"] = null;
    if (!given.length) continue;
    const v = Number(b[k]);
    if (!Number.isInteger(v) || v < 0 || v > 10) bad("Each score must be a whole number from 0 to 10.");
    s[k] = v;
    s.total = (s.total || 0) + v;
    s[k + "_why"] = clean(b[k + "_why"], 300);
  }
  return s;
}

async function createDeal(request, env, me, ctx) {
  // Nobody shares a deal before making the investor statement: without it, a brand-new account could email
  // every cleared member of its hunt with its own invest link. The app asks for the statement at sign-in; this holds for the API too.
  if (me.accredited == null && me.role !== "admin") throw new HttpError(403, "no_statement", "Make your investor statement before sharing a deal. It takes a minute.");
  const b = await readJson(request);
  const f = dealFields(b);
  // Until the sharer is cleared (statement plus the 30-day wait), the deal carries no invest link and
  // sends no new-deal email or live notice. A brand-new account can't put a payment link in front of members.
  const held = !cleared(me) && me.role !== "admin";
  if (held) f.invest_url = null;
  if (!f.customers || !f.traction || !f.acquisition || !f.competition) bad("Answer the four questions under Where is it today? \"None yet\" is a fine answer.");
  if (!f.end_state || !f.flywheel || !f.next_goal || !f.blocker) bad("Answer the four questions under Where is it going?");
  if (b.meets_standard !== true) bad("Confirm the company meets our standard: no gambling, adult content, or cheating or deceiving people.");
  if (b.investing !== true) bad("Members share only deals they invest in themselves. Confirm you're investing your own money in this round.");
  const verifyEmail = String(b.verify_email || "").trim();
  const verifyAs = { as: b.verify_as || "self", investor: clean(b.verify_investor, 120) };
  if (verifyEmail) { const problem = companyEmailProblem(verifyEmail, f.website) || investedAsProblem(verifyAs.as, verifyAs.investor); if (problem) bad(problem); }
  const s = scoreFields({ ...(b.score || {}), met: true });   // whoever brings a deal knows the founders
  const recId = typeof b.rec_id === "string" && /^[0-9a-f-]{36}$/.test(b.rec_id) ? b.rec_id : null;
  const fromRec = recId && (await env.DB.prepare("SELECT 1 FROM recordings WHERE id = ? AND member_id = ?").bind(recId, me.id).first()) ? 1 : 0;
  const appId = typeof b.app_id === "string" && /^[0-9a-f-]{36}$/.test(b.app_id) ? b.app_id : null;
  if (appId && !(await env.DB.prepare("SELECT 1 FROM applications WHERE id = ? AND claimed_by = ? AND status = 'claimed'").bind(appId, me.id).first()))
    bad("Take the call on this application before sharing it.");
  // The deal's home hunt: always the one the bringer picked, even when they're in only one.
  const mine = (await env.DB.prepare("SELECT hunt FROM memberships WHERE person = ? ORDER BY joined_at, hunt").bind(me.id).all()).results.map((r) => r.hunt);
  const home = mine.includes(b.home_hunt) ? b.home_hunt : null;
  if (!home) bad(mine.length ? "Choose which hunt this deal is for." : "Start or join a hunt before sharing a deal.");
  // A day's ceiling per account, so nobody can flood the hunt's inboxes with new-deal emails.
  if (!(await allow(env, `deals:${me.id}`, DEALS_PER_DAY, 86400))) throw new HttpError(429, "rate_limited", `You've shared ${DEALS_PER_DAY} deals today. Share the next one tomorrow.`);
  const id = crypto.randomUUID(), t = now();
  const row = { id, poster_id: me.id, home_hunt: home, ...f, from_recording: fromRec, application_id: appId, status: "reviewing", investing_at: t, created_at: t, updated_at: t };
  // Seal the deal as shared: the time is the server's, and the seal's hash goes into the sharer's call on the ledger.
  const sealed = sealBody(row);
  await env.DB.batch([
    insertRow(env, "deals", row),
    env.DB.prepare("INSERT INTO deal_seals (deal_id, body, hash, at) VALUES (?, ?, ?, ?)").bind(id, sealed, await sha256(sealed), t),
    insertScore(env, id, me.id, s, t),
    ...(appId ? [env.DB.prepare("UPDATE applications SET status = 'posted', deal_id = ? WHERE id = ?").bind(id, appId)] : []),
  ]);
  await recordCall(env, id, me.id);
  if (fromRec) await deleteRecording(env, me, recId); // the transcript goes once the deal is posted
  // The deal is shared either way; a request that can't go out now can be sent again from the deal page.
  if (verifyEmail && !me.demo) { try { await askCompany(env, me, { id, company: f.company, website: f.website, poster_id: me.id }, verifyEmail, verifyAs); } catch (e) { console.log("verify ask", e && e.message); } }
  const name = me.name || me.email;
  // The live notice follows the same rule as the new-deal email (I16): the deal's hunt, cleared, at this check size,
  // and not anyone who blocked the bringer. The bringer is always on the list, so their own open apps hear it too.
  const inHome = (await env.DB.prepare(`SELECT id FROM users WHERE status = 'active' AND (id = ?1 OR ((tier IS NULL OR ?2 IS NULL OR tier >= ?2) AND ${clearedSql()}
    AND id IN (SELECT person FROM memberships WHERE hunt = ?3) AND id NOT IN (SELECT user_id FROM blocks WHERE blocked_id = ?1)))`).bind(me.id, f.min_tier, home).all()).results.map((r) => r.id);
  if (held) return json({ ok: true, id, held: true });
  await notify(env, { type: "deal_posted", deal: { id, company: f.company, one_liner: f.one_liner, poster: name } }, inHome);
  if (ctx) ctx.waitUntil(emailNewDeal(env, { id, company: f.company, one_liner: f.one_liner, round_type: f.round_type, min_tier: f.min_tier, poster: name, poster_id: me.id, home_hunt: home }));
  return json({ ok: true, id });
}

// Calls lock once they're in: you see everyone else's only after adding yours, so yours stays your own.
// Framework Phase 1 (Proof): a record that proves itself (migrations/0027_ledger.sql).
// Each entry's hash covers the entry before it, so changing any old entry breaks every hash
// after it. Entry content stays private; only its hash is chained. A salt keeps short content
// such as a bare "yes" from being guessed from its hash. Anyone can check a chain with
// scripts/verify-record.mjs.
const ZERO_HASH = "0".repeat(64);
const hex = (a) => [...a].map((x) => x.toString(16).padStart(2, "0")).join("");
const linkHash = (seq, prev, bodyHash) => sha256(`${seq}|${prev}|${bodyHash}`);

async function appendLedger(env, kind, ref, memberId, content, at = now()) {
  const body = JSON.stringify({ kind, ref, ...content, at, salt: hex(crypto.getRandomValues(new Uint8Array(16))) });
  const bodyHash = await sha256(body);
  for (let tries = 0; tries < 6; tries++) {
    const last = await env.DB.prepare("SELECT seq, hash FROM ledger ORDER BY seq DESC LIMIT 1").first();
    const seq = (last?.seq || 0) + 1, prev = last?.hash || ZERO_HASH;
    try {
      await env.DB.prepare("INSERT INTO ledger (seq, kind, ref, member_id, body, body_hash, prev, hash, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(seq, kind, ref, memberId, body, bodyHash, prev, await linkHash(seq, prev, bodyHash), at).run();
      return true;
    } catch (e) {
      if (await env.DB.prepare("SELECT 1 FROM ledger WHERE ref = ?").bind(ref).first()) return false;   // already on the record
      if (!/UNIQUE|constraint/i.test(String(e))) throw e;                                               // otherwise someone took this seq: retry
    }
  }
  throw new Error("ledger busy");
}
// A failed append never blocks a call; the nightly job catches up anything missed.
const safeLedger = async (f) => { try { await f(); } catch (e) { console.error("ledger", e); } };

const callContent = (r) => {
  const c = { deal: r.deal_id, member: r.member_id, yes: r.yes, why: r.why ?? null, met: r.met ?? null };
  for (const k of SCORE_KEYS) if (r[k] != null) c[k] = r[k];
  if (r.total != null) c.total = r.total;
  if (r.seal_hash) c.seal = r.seal_hash;   // the sharer's own call carries the deal's seal
  return c;
};
const SEAL_OF_CALL = `(SELECT ds.hash FROM deal_seals ds JOIN deals dd ON dd.id = ds.deal_id WHERE ds.deal_id = s.deal_id AND dd.poster_id = s.member_id) AS seal_hash`;
const recordCall = (env, dealId, memberId) => safeLedger(async () => {
  const r = await env.DB.prepare(`SELECT s.*, ${SEAL_OF_CALL} FROM scores s WHERE s.deal_id = ? AND s.member_id = ?`).bind(dealId, memberId).first();
  if (r) await appendLedger(env, "call", `call:${dealId}:${memberId}`, memberId, callContent(r), r.updated_at);
});
const outcomeContent = (d) => ({ deal: d.id, outcome: d.outcome, note: d.outcome_note ?? null, by: d.outcome_by ?? null, confirmed_by: d.outcome_confirmed_by ?? null, source: d.outcome_source ?? null });
const recordOutcome = (env, dealId) => safeLedger(async () => {
  const d = await env.DB.prepare("SELECT id, outcome, outcome_note, outcome_at, outcome_by, outcome_confirmed_by, outcome_source FROM deals WHERE id = ?").bind(dealId).first();
  if (d?.outcome && d.outcome_at) await appendLedger(env, "outcome", `outcome:${d.id}:${d.outcome_at}`, null, outcomeContent(d), d.outcome_at);
});

// Nightly: put anything missed on the record, oldest first, then seal the day's fingerprint.
async function sealLedger(env) {
  const calls = await env.DB.prepare(`SELECT s.*, ${SEAL_OF_CALL} FROM scores s WHERE NOT EXISTS
    (SELECT 1 FROM ledger l WHERE l.ref = 'call:' || s.deal_id || ':' || s.member_id) ORDER BY s.updated_at LIMIT 200`).all();
  const outs = await env.DB.prepare(`SELECT id, outcome, outcome_note, outcome_at, outcome_by, outcome_confirmed_by, outcome_source FROM deals d
    WHERE outcome IS NOT NULL AND outcome_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM ledger l WHERE l.ref = 'outcome:' || d.id || ':' || d.outcome_at)
    ORDER BY outcome_at LIMIT 50`).all();
  const todo = [...calls.results.map((r) => ({ at: r.updated_at, go: () => appendLedger(env, "call", `call:${r.deal_id}:${r.member_id}`, r.member_id, callContent(r), r.updated_at) })),
    ...outs.results.map((d) => ({ at: d.outcome_at, go: () => appendLedger(env, "outcome", `outcome:${d.id}:${d.outcome_at}`, null, outcomeContent(d), d.outcome_at) }))]
    .sort((a, b) => a.at - b.at);
  for (const t of todo) await t.go();
  const head = await env.DB.prepare("SELECT seq, hash FROM ledger ORDER BY seq DESC LIMIT 1").first();
  if (head) await env.DB.prepare("INSERT OR IGNORE INTO ledger_heads (day, seq, hash, at) VALUES (?, ?, ?, ?)")
    .bind(new Date().toISOString().slice(0, 10), head.seq, head.hash, now()).run();
  return { added: todo.length, head };
}

// Public: the chain's daily fingerprints. They reveal nothing about anyone's calls.
async function ledgerFingerprints(env) {
  const { results } = await env.DB.prepare("SELECT day, seq, hash FROM ledger_heads ORDER BY day").all();
  return json({ about: "Daily fingerprints of the Stag Hunt record. Check it with staghunts.com/verify-record.mjs.", fingerprints: results });
}

// Your record, provably intact: your own entries in full, plus the whole chain as hashes only.
async function myLedger(env, me) {
  const [chain, mine, heads] = await Promise.all([
    env.DB.prepare("SELECT seq, body_hash, prev, hash FROM ledger ORDER BY seq").all(),
    env.DB.prepare("SELECT seq, kind, body FROM ledger WHERE member_id = ? ORDER BY seq").bind(me.id).all(),
    env.DB.prepare("SELECT day, seq, hash FROM ledger_heads ORDER BY day").all(),
  ]);
  const file = { about: "Your Stag Hunt record. Check it with staghunts.com/verify-record.mjs.",
    downloaded_at: new Date().toISOString(), mine: mine.results, chain: chain.results, fingerprints: heads.results };
  return new Response(JSON.stringify(file, null, 1), { headers: { "content-type": "application/json; charset=utf-8",
    "content-disposition": `attachment; filename="stag-hunt-record-${new Date().toISOString().slice(0, 10)}.json"`, "cache-control": "no-store" } });
}

const insertScore = (env, dealId, memberId, s, t) => insertRow(env, "scores", { deal_id: dealId, member_id: memberId, ...s, updated_at: t });

async function loadDeal(env, id) {
  const d = await env.DB.prepare(DEAL_LIST_SQL + " WHERE d.id = ?").bind(id).first();
  if (!d) throw new HttpError(404, "not_found", "Deal not found.");
  return d;
}

async function getDeal(env, me, id) {
  const deal = await loadDeal(env, id);
  // A log of who saw what (How I Run Stag Hunt): one row per view, kept a year. A failed write never blocks the page.
  try { await env.DB.prepare("INSERT INTO deal_views (deal_id, member_id, at) VALUES (?, ?, ?)").bind(id, me.id, now()).run(); }
  catch (e) { console.log("deal_views", e && e.message); }
  const [scores, investments, updates, intros, seal, edits, after] = await Promise.all([
    env.DB.prepare(`SELECT s.*, COALESCE(u.name,u.email) AS name FROM scores s JOIN users u ON u.id = s.member_id WHERE s.deal_id = ? ORDER BY s.updated_at`).bind(id).all(),
    env.DB.prepare(`SELECT i.*, COALESCE(u.name,u.email) AS name FROM investments i JOIN users u ON u.id = i.member_id WHERE i.deal_id = ? ORDER BY i.updated_at`).bind(id).all(),
    env.DB.prepare(`SELECT d.*, COALESCE(u.name,u.email) AS name FROM deal_updates d JOIN users u ON u.id = d.member_id WHERE d.deal_id = ? ORDER BY d.created_at DESC`).bind(id).all(),
    env.DB.prepare(`SELECT i.member_id, i.created_at, i.note, i.status, i.answered_at, COALESCE(u.name,u.email) AS name FROM intros i JOIN users u ON u.id = i.member_id WHERE i.deal_id = ? ORDER BY i.created_at`).bind(id).all(),
    env.DB.prepare("SELECT hash, at FROM deal_seals WHERE deal_id = ?").bind(id).first(),
    env.DB.prepare(`SELECT e.field, e.before, e.after, e.at, COALESCE(u.name, 'A member') AS name FROM deal_edits e LEFT JOIN users u ON u.id = e.by WHERE e.deal_id = ? ORDER BY e.at, e.id`).bind(id).all(),
    env.DB.prepare("SELECT met, updated_at FROM after_yes WHERE deal_id = ? AND member_id = ?").bind(id, me.id).first(),
  ]);
  // Whoever brought the deal (and admins) see who asked to meet the team; everyone else sees the count and their own request.
  const canSeeIntros = deal.poster_id === me.id || me.role === "admin";
  const myIntro = intros.results.find((x) => x.member_id === me.id);
  const introInfo = { count: intros.results.length, mine: !!myIntro, my_status: myIntro?.status || null,
    who: canSeeIntros ? intros.results.map((x) => ({ member_id: x.member_id, name: x.name, at: x.created_at, note: x.note, status: x.status })) : [] };
  // What the sharer stated when they shared it, and every later change to a sealed fact.
  const canVerify = deal.poster_id === me.id || me.role === "admin";
  const lastOf = (method) => env.DB.prepare(`SELECT method, status, reason, founder_email, file_name, created_at, decided_at
    FROM deal_verifications WHERE deal_id = ? AND method = ? AND status != 'canceled' ORDER BY created_at DESC LIMIT 1`).bind(id, method).first();
  const [askCo, askProof] = canVerify && !deal.verified_at ? await Promise.all([lastOf("company"), lastOf("proof")]) : [null, null];
  const trust = { sealed_at: seal?.at || null, seal: seal?.hash || null, investing_at: deal.investing_at || null,
    verified_at: deal.verified_at || null, verified_as: deal.verified_as || null, verify_by: deal.verify_by || null,
    company_ok_at: deal.company_ok_at || null, proof_ok_at: deal.proof_ok_at || null,
    counts: countsToward(deal, now()), can_verify: canVerify && !deal.verified_at, uploads: !!env.PROOFS,
    company_request: askCo || null, proof_request: askProof || null,
    sharer_logged: investments.results.some((i) => i.member_id === deal.poster_id),
    edits: edits.results.map((e) => ({ ...e, label: FIELD_LABELS[e.field] || e.field })) };
  const pledges = await pledgeSummary(env, me, id, deal.poster_id);
  const shown = hideScores(bare(deal), me, new Set(scores.results.some((x) => x.member_id === me.id) ? [deal.id] : []));
  const nameOf = async (uid) => uid ? (await env.DB.prepare("SELECT COALESCE(name, email) AS n FROM users WHERE id = ?").bind(uid).first())?.n?.split("@")[0] || null : null;
  const [pendingName, outcomeName, confirmName] = await Promise.all([nameOf(deal.pending_by), nameOf(deal.outcome_by), nameOf(deal.outcome_confirmed_by)]);
  const outcomeInfo = { pending_name: pendingName, by_name: outcomeName, confirmed_name: confirmName, mine_pending: deal.pending_by === me.id };
  // Members you blocked: their calls, investments and updates don't show for you. Counts stay true.
  const blocked = await blockedIds(env, me);
  const keep = (rows) => rows.filter((x) => !blocked.has(x.member_id));
  return json({ deal: { ...shown, poster_blocked: blocked.has(deal.poster_id) }, scores: shown.scores_hidden ? [] : keep(scores.results), investments: keep(investments.results), updates: keep(updates.results), intros: introInfo, trust, pledges, outcome: outcomeInfo, after_yes: after || null, can_edit: deal.poster_id === me.id || me.role === "admin" });
}

async function updateDeal(request, env, me, id) {
  const deal = await loadDeal(env, id);
  if (deal.poster_id !== me.id && me.role !== "admin") throw new HttpError(403, "forbidden", "Only the member who shared it or an admin can edit this deal.");
  const b = await readJson(request);
  if (b.status !== undefined && Object.keys(b).length === 1) {
    if (!STATUSES.includes(b.status)) bad("Unknown status.");
    await env.DB.prepare("UPDATE deals SET status = ?, updated_at = ? WHERE id = ?").bind(b.status, now(), id).run();
  } else {
    const f = dealFields(b);
    if (!cleared(me) && me.role !== "admin") f.invest_url = deal.invest_url || null;   // No invest link until cleared
    const t = now();
    const row = { ...f, status: STATUSES.includes(b.status) ? b.status : deal.status, updated_at: t };
    const cols = Object.keys(row);
    // A sealed fact can be fixed, never quietly: every change is kept for good and shown on the deal.
    const changes = sealedChanges(deal, f);
    await env.DB.batch([
      env.DB.prepare(`UPDATE deals SET ${cols.map((c) => c + " = ?").join(", ")} WHERE id = ?`).bind(...cols.map((c) => row[c]), id),
      ...changes.map((c) => env.DB.prepare("INSERT INTO deal_edits (deal_id, field, before, after, by, at) VALUES (?, ?, ?, ?, ?, ?)").bind(id, c.field, c.before, c.after, me.id, t)),
    ]);
  }
  await notify(env, { type: "changed", what: "deal", id });
  return json({ ok: true });
}

// Framework Phase 2, shares (I10): a deal leaves its home hunt only with the founder's yes. Whoever brought the
// deal shares it to another hunt they are in and states that the founder agreed; that statement is kept with its time.
// Off until env.SHARING = "on": whether sharing a deal wider counts as advertising a round is with the lawyer.
async function shareDeal(request, env, me, id, action) {
  if (env.SHARING !== "on") throw new HttpError(403, "not_open", "Sharing a deal with another hunt isn't open yet.");
  const deal = await env.DB.prepare("SELECT poster_id, home_hunt FROM deals WHERE id = ?").bind(id).first();
  if (!deal) throw new HttpError(404, "not_found", "Deal not found.");
  if (deal.poster_id !== me.id) throw new HttpError(403, "forbidden", "Only whoever brought the deal can share it.");
  const b = await readJson(request);
  const hunt = typeof b.hunt === "string" && /^[0-9a-f-]{36}$/.test(b.hunt) ? b.hunt : null;
  if (!hunt || !me.hunts.has(hunt)) bad("Choose a hunt you're in.");
  if (action === "unshare") {
    await env.DB.prepare("DELETE FROM deal_shares WHERE deal = ? AND hunt = ?").bind(id, hunt).run();
  } else {
    if (hunt === deal.home_hunt) bad("That's already the deal's home hunt.");
    if (b.founder_ok !== true) bad("A deal leaves its hunt only with the founder's yes. Confirm the founder agreed.");
    const t = now();
    await env.DB.prepare("INSERT OR IGNORE INTO deal_shares (deal, hunt, shared_by, founder_ok_at, created_at) VALUES (?, ?, ?, ?, ?)").bind(id, hunt, me.id, t, t).run();
  }
  await notify(env, { type: "changed", what: "deal", id });
  return json({ ok: true });
}

async function deleteDeal(env, id) {
  await dropProofFiles(env, "deal_id", id);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM deal_verifications WHERE deal_id = ?").bind(id),
    env.DB.prepare("DELETE FROM scores WHERE deal_id = ?").bind(id),
    env.DB.prepare("DELETE FROM intros WHERE deal_id = ?").bind(id),
    env.DB.prepare("DELETE FROM investments WHERE deal_id = ?").bind(id),
    env.DB.prepare("DELETE FROM after_yes WHERE deal_id = ?").bind(id),
    env.DB.prepare("DELETE FROM pledges WHERE deal_id = ?").bind(id),
    env.DB.prepare("DELETE FROM deal_updates WHERE deal_id = ?").bind(id),
    env.DB.prepare("DELETE FROM messages WHERE room = ?").bind("deal:" + id),
    env.DB.prepare("DELETE FROM deals WHERE id = ?").bind(id),
  ]);
  await notify(env, { type: "changed", what: "deal", id, deleted: true });
  return json({ ok: true });
}

// Architecture 7.1, can_call: the deal is still in review, and nobody calls the deal they brought.
async function scoreDeal(request, env, me, id) {
  const deal = await loadDeal(env, id);
  if (deal.poster_id === me.id) bad("You brought this deal, so your call wouldn't be independent. Calls are for everyone else.");
  if (!SCORING.includes(deal.status)) bad("Calls are closed. This deal has left review, so a call now would be made after the fact.");
  if (await env.DB.prepare("SELECT 1 FROM scores WHERE deal_id = ? AND member_id = ?").bind(id, me.id).first())
    throw new HttpError(409, "locked", "You've already made your call on this deal. Calls lock once they're in, so everyone's stays their own.");
  const s = scoreFields(await readJson(request));
  await insertScore(env, id, me.id, s, now()).run();
  await recordCall(env, id, me.id);
  await notify(env, { type: "changed", what: "deal", id });
  return json({ ok: true });
}

// Contact the sharer, double opt-in. Asking sends the sharer your name and an optional note, never your
// email address. Only if the sharer accepts does each of you get the other's address. Stag Hunt does nothing more.
const INTROS_PER_DAY = 20;
async function requestIntro(request, env, me, id) {
  if (me.role === "observer") throw new HttpError(403, "forbidden", "Observers can't ask for introductions.");
  const deal = await env.DB.prepare(`SELECT d.company, d.poster_id, u.email AS poster_email, COALESCE(u.name,u.email) AS poster_name
    FROM deals d JOIN users u ON u.id = d.poster_id WHERE d.id = ?`).bind(id).first();
  if (!deal) throw new HttpError(404, "not_found", "Deal not found.");
  if (deal.poster_id === me.id) bad("You brought this deal, so you already know the founders.");
  if (await env.DB.prepare("SELECT 1 FROM blocks WHERE (user_id = ?1 AND blocked_id = ?2) OR (user_id = ?2 AND blocked_id = ?1)").bind(me.id, deal.poster_id).first())
    bad("You can't send this member a request.");
  const note = clean((await readJson(request)).note, 300);
  if (await env.DB.prepare("SELECT 1 FROM intros WHERE deal_id = ? AND member_id = ?").bind(id, me.id).first()) return json({ ok: true, already: true });
  if (!(await allow(env, `intros:${me.id}`, INTROS_PER_DAY, 86400))) throw new HttpError(429, "rate_limited", "You've sent a lot of requests today. Try again tomorrow.");
  await env.DB.prepare("INSERT OR IGNORE INTO intros (deal_id, member_id, created_at, note, status) VALUES (?, ?, ?, ?, 'waiting')").bind(id, me.id, now(), note).run();
  const who = me.name || "A member";
  const link = dealLink(id);
  await sendMail(env, deal.poster_email, `${who} would like an intro to ${deal.company}`,
    `${who} would like an introduction to the founders of ${deal.company}, the deal you shared on Stag Hunt.${note ? `\n\nTheir note: ${note}` : ""}\n\nOpen the deal to accept or say not now. Neither of you gets the other's email address unless you accept.\n\n${link}`,
    mailLayout(env.APP_NAME,
      mailKicker("Introduction request") + mailTitle(escHtml(deal.company)) +
      mailPara(`${escHtml(who)} would like an introduction to the founders. You shared the deal, so the choice is yours.`, 6) +
      (note ? mailPara(`Their note: ${escHtml(note)}`, 6) : "") +
      mailNote("Neither of you gets the other's email address unless you accept.") + mailBtn(link, "Open the deal")));
  await notify(env, { type: "changed", what: "deal", id });
  return json({ ok: true });
}

// The sharer answers. Accept: both get the other's email address. Decline: the requester hears "not now", with no reason.
async function answerIntro(request, env, me, id, memberId) {
  const deal = await env.DB.prepare(`SELECT d.company, d.poster_id FROM deals d WHERE d.id = ?`).bind(id).first();
  if (!deal) throw new HttpError(404, "not_found", "Deal not found.");
  const intro = await env.DB.prepare("SELECT status FROM intros WHERE deal_id = ? AND member_id = ?").bind(id, memberId).first();
  const accept = (await readJson(request)).accept;
  const problem = answerProblem(intro, deal, me, accept);
  if (problem) bad(problem);
  const r = await env.DB.prepare("UPDATE intros SET status = ?, answered_at = ? WHERE deal_id = ? AND member_id = ? AND status = 'waiting'")
    .bind(accept ? "accepted" : "declined", now(), id, memberId).run();
  if (!r.meta.changes) bad("You've already answered this request.");
  const asker = await env.DB.prepare("SELECT email, COALESCE(name, 'A member') AS name FROM users WHERE id = ? AND status = 'active'").bind(memberId).first();
  const link = dealLink(id);
  if (asker && accept) {
    const sharer = me.name || "The member who shared it";
    await sendMail(env, asker.email, `${sharer} accepted your intro request for ${deal.company}`,
      `${sharer} accepted your request for an introduction to the founders of ${deal.company}. You can reach them at ${me.email}, or reply to this email.\n\n${link}`,
      mailLayout(env.APP_NAME, mailKicker("Introduction") + mailTitle(escHtml(deal.company)) +
        mailPara(`${escHtml(sharer)} accepted your request. You can reach them at <b>${escHtml(me.email)}</b>, or reply to this email.`, 6) + mailBtn(link, "Open the deal")),
      { replyTo: me.email });
    await sendMail(env, me.email, `You accepted ${asker.name}'s intro request for ${deal.company}`,
      `You can reach ${asker.name} at ${asker.email}, or reply to this email.\n\n${link}`,
      mailLayout(env.APP_NAME, mailKicker("Introduction") + mailTitle(escHtml(deal.company)) +
        mailPara(`You can reach ${escHtml(asker.name)} at <b>${escHtml(asker.email)}</b>, or reply to this email.`, 6) + mailBtn(link, "Open the deal")),
      { replyTo: asker.email });
  } else if (asker) {
    await sendMail(env, asker.email, `Your intro request for ${deal.company}`,
      `The member who shared ${deal.company} can't make this introduction right now. Nobody's email address was shared.\n\n${link}`,
      mailLayout(env.APP_NAME, mailKicker("Introduction") + mailTitle(escHtml(deal.company)) +
        mailPara("The member who shared this deal can't make this introduction right now. Nobody's email address was shared.", 6) + mailBtn(link, "Open the deal")));
  }
  await notify(env, { type: "changed", what: "deal", id });
  return json({ ok: true });
}

// Verified deals: whether the sharer's own money really reached the company. Two checks, both needed: a founder on
// the company's own domain confirms it from a one-click link and signs with their name and title, and the sharer uploads
// proof of the transfer that an admin checks once. The proof file is deleted as soon as it's decided (or after
// PROOF_KEEP); its hash stays in deal_verifications.
// A verified mark says the money is there. It says nothing about the company.
const confirmLink = (token) => `${RP_ORIGIN}/verify/#${token}`;
const verifyTokenHash = (env, token) => sha256(`${env.AUTH_SECRET}:verify:${token}`);
const memberNamed = (u) => String(u.name || "").trim() || "A Stag Hunt member";

async function verifiableDeal(env, me, id, step) {
  const deal = await env.DB.prepare("SELECT id, company, website, poster_id, verified_at, company_ok_at, proof_ok_at FROM deals WHERE id = ?").bind(id).first();
  if (!deal) throw new HttpError(404, "not_found", "Deal not found.");
  if (deal.poster_id !== me.id && me.role !== "admin") throw new HttpError(403, "forbidden", "Only the member who shared it can verify this deal.");
  if (me.demo) bad("The App Review account is a demo and can't verify deals.");
  if (deal.verified_at) bad("This deal is already verified.");
  if (step === "company" && deal.company_ok_at) bad("The company has already confirmed it. Upload proof of the transfer to finish.");
  if (step === "proof" && deal.proof_ok_at) bad("Your proof has already been checked. The company's confirmation is the last step.");
  return deal;
}

// Ask the company about the sharer's investment (an admin may send it for them). One open request per deal.
async function askCompany(env, me, deal, email, { as, investor } = {}) {
  const sharer = deal.poster_id === me.id ? me : await env.DB.prepare("SELECT id, name, email FROM users WHERE id = ?").bind(deal.poster_id).first();
  const problem = companyEmailProblem(email, deal.website);
  if (problem) bad(problem);
  const to = normalizeEmail(email);
  if (!to) bad("That doesn't look like an email address.");
  if (to === normalizeEmail(sharer.email)) bad("Someone else at the company has to confirm it, not you.");
  const asProblem = investedAsProblem(as, investor);
  if (asProblem) bad(asProblem);
  const investorName = clean(investor, 120) || memberNamed(sharer);
  if (!(await allow(env, `verifyask:${me.id}`, 10, 86400))) bad("That's a lot of requests for one day. Try again tomorrow.", "rate_limited");
  if (!(await allow(env, `verifyto:${to}`, 3, 7 * 86400))) bad("We've already asked that founder a few times this week. Try again later, or upload proof instead.", "rate_limited");
  const t = now(), token = randomToken();
  await env.DB.batch([
    env.DB.prepare(`UPDATE deal_verifications SET status = 'canceled', founder_email = NULL, token_hash = NULL, decided_at = ?
      WHERE deal_id = ? AND method = 'company' AND status IN ('waiting', 'not_yet')`).bind(t, deal.id),
    env.DB.prepare(`INSERT INTO deal_verifications (id, deal_id, member_id, method, founder_email, token_hash, status, invested_as, investor_name, created_at)
      VALUES (?, ?, ?, 'company', ?, ?, 'waiting', ?, ?, ?)`).bind(crypto.randomUUID(), deal.id, sharer.id, to, await verifyTokenHash(env, token), as, investorName, t),
  ]);
  const mail = companyAskMail(env, deal, sharer, token, { as, investor: investorName });
  // Replies go to a real inbox, never the member's own address.
  let sent = await sendMail(env, to, ...mail, { fromEmail: env.INVITE_FROM, replyTo: env.INVITE_REPLY_TO, resend: true });
  if (!sent) sent = await sendMail(env, to, ...mail, { replyTo: env.INVITE_REPLY_TO });
  await notify(env, { type: "changed", what: "deal", id: deal.id });
  return sent;
}

function companyAskMail(env, deal, sharer, token, { as, investor }) {
  const member = memberNamed(sharer), link = confirmLink(token);
  const how = as === "own_entity" ? ` through ${investor}` : "";
  return [`Did ${member} invest in ${deal.company}?`,
    `${member} said they invested in ${deal.company}'s current round${how} and asked Stag Hunt to confirm it with you.\n\nDid the money arrive? Answer in one click: ${link}\n\nWe don't ask for or show any amount. If you don't know ${member} or didn't expect this, answer No.\n\nStag Hunt is where investors share the private deals they put their own money into.`,
    mailLayout(env.APP_NAME,
      mailKicker("A quick check") + mailTitle(escHtml(deal.company)) +
      mailPara(`${escHtml(member)} said they invested in ${escHtml(deal.company)}'s current round${escHtml(how)} and asked us to confirm it with you. Did the money arrive?`, 6) +
      mailBtn(link, "Answer in one click") +
      mailNote(`We don't ask for or show any amount. If you don't know ${escHtml(member)} or didn't expect this, answer No. Stag Hunt is where investors share the private deals they put their own money into.`),
      "", false)];
}

async function verifyDeal(request, env, me, id) {
  const deal = await verifiableDeal(env, me, id, "company");
  const b = await readJson(request);
  const emailed = await askCompany(env, me, deal, b.email, { as: b.invested_as, investor: b.investor_name });
  return json({ ok: true, emailed });
}

// What the founder's page shows: the company and the member's name. No emails, no amounts.
async function verifyRequest(env, token) {
  const v = await env.DB.prepare(`SELECT v.id, v.status, v.deal_id, v.invested_as, v.investor_name, d.company, COALESCE(u.name, '') AS name
    FROM deal_verifications v JOIN deals d ON d.id = v.deal_id JOIN users u ON u.id = v.member_id
    WHERE v.method = 'company' AND v.token_hash = ?`).bind(await verifyTokenHash(env, token)).first();
  if (!v) throw new HttpError(404, "not_found", "This link isn't valid, or the request has ended. Copy the whole link from the email and open it again.");
  return v;
}
async function getVerifyRequest(env, token) {
  const v = await verifyRequest(env, token);
  return json({ status: v.status, company: v.company, member: memberNamed(v), invested_as: v.invested_as || "self", investor: v.investor_name || memberNamed(v) });
}

async function answerVerifyRequest(request, env, token) {
  if (!(await allow(env, `verifyans:${token.slice(0, 16)}`, 20, 3600))) bad("Too many tries. Wait a little and try again.", "rate_limited");
  const v = await verifyRequest(env, token);
  const body = await readJson(request);
  const status = COMPANY_ANSWERS[body.answer];
  if (!status) bad("Answer yes, no or not yet.");
  if (!["waiting", "not_yet"].includes(v.status)) bad("This request has already been answered.");
  let signer = null;
  if (status === "verified") {
    if (body.not_insider !== true) bad(`Confirm ${memberNamed(v)} doesn't work at ${v.company} and isn't family of anyone who does. If they do, answer No.`);
    signer = { name: clean(body.signer_name, 120), title: clean(body.signer_title, 120) };
    if (!signer.name || signer.name.length < 3) bad("Type your full name.");
    if (!signer.title) bad("Type your title at the company.");
  }
  const t = now(), done = status !== "not_yet";
  const r = await env.DB.prepare(`UPDATE deal_verifications SET status = ?, decided_at = ?, signer_name = ?, signer_title = ?, not_insider = ?${done ? ", founder_email = NULL, token_hash = NULL" : ""}
    WHERE id = ? AND status IN ('waiting', 'not_yet')`).bind(status, t, signer?.name || null, signer?.title || null, signer ? 1 : null, v.id).run();
  if (!r.meta.changes) bad("This request has already been answered.");
  const deal = await env.DB.prepare("SELECT id, company, poster_id FROM deals WHERE id = ?").bind(v.deal_id).first();
  const sharer = await env.DB.prepare("SELECT email, name FROM users WHERE id = ? AND status = 'active'").bind(deal.poster_id).first();
  const link = dealLink(deal.id);
  if (status === "verified") {
    const after = await passCheck(env, deal.id, "company_ok_at", v.invested_as, t);
    const next = after.verified_at ? "Your proof was already checked, so the deal now shows as verified." : "One more step: upload proof of the transfer from the deal page.";
    if (sharer) await sendMail(env, sharer.email, `${deal.company} confirmed your investment`,
      `${deal.company} confirmed your money arrived. ${next}\n\n${link}`,
      mailLayout(env.APP_NAME, mailKicker(after.verified_at ? "Verified" : "Confirmed") + mailTitle(escHtml(deal.company)) +
        mailPara(`The company confirmed your money arrived. ${next}`, 6) + mailBtn(link, "Open the deal")));
  } else if (status === "declined") {
    if (sharer) await sendMail(env, sharer.email, `${deal.company} didn't confirm your investment`,
      `The founder you asked said No: they couldn't confirm you invested in ${deal.company}'s round. If that's a mistake, ask another founder from the deal page.\n\n${link}`,
      mailLayout(env.APP_NAME, mailKicker("Not verified") + mailTitle(escHtml(deal.company)) +
        mailPara("The founder you asked said No: they couldn't confirm you invested in this round. If that's a mistake, ask another founder from the deal page.", 6) + mailBtn(link, "Open the deal")));
    await mailAdmins(env, `A founder said No: ${deal.company}`,
      `A founder of ${deal.company} said they couldn't confirm that ${memberNamed(v)} invested. Worth a look.\n\n${link}`);
  } else if (sharer) {
    await sendMail(env, sharer.email, `${deal.company} says the round is still closing`,
      `The founder you asked says your investment in ${deal.company} isn't in yet. They can answer again from the same link once it is.\n\n${link}`,
      mailLayout(env.APP_NAME, mailKicker("Not yet") + mailTitle(escHtml(deal.company)) +
        mailPara("The founder you asked says your investment isn't in yet. They can answer again from the same link once it is.", 6) + mailBtn(link, "Open the deal")));
  }
  await notify(env, { type: "changed", what: "deal", id: deal.id });
  return json({ ok: true, status });
}

// One check passed. The deal is verified once the other is in too.
async function passCheck(env, dealId, column, investedAs, t) {
  await env.DB.prepare(`UPDATE deals SET ${column} = ?, verified_as = COALESCE(verified_as, ?) WHERE id = ?`).bind(t, investedAs || "self", dealId).run();
  const d = await env.DB.prepare("SELECT company_ok_at, proof_ok_at, verified_at FROM deals WHERE id = ?").bind(dealId).first();
  if (bothChecks(d) && !d.verified_at) {
    await env.DB.prepare("UPDATE deals SET verified_at = ? WHERE id = ? AND verified_at IS NULL").bind(t, dealId).run();
    d.verified_at = t;
  }
  return d;
}

async function mailAdmins(env, subject, text) {
  const { results } = await env.DB.prepare("SELECT email FROM users WHERE status = 'active' AND role = 'admin'").all();
  const body = mailLayout(env.APP_NAME, mailKicker("For admins") + mailPara(escHtml(text).replace(/\n/g, "<br>")), "", false);
  for (const a of results) await sendMail(env, a.email, subject, text, body);
}

// Upload proof. The file goes straight to the private PROOFS bucket, never to the database.
async function uploadProof(request, env, me, id, url) {
  const deal = await verifiableDeal(env, me, id, "proof");
  const as = url.searchParams.get("as") || "self", investor = clean(url.searchParams.get("investor"), 120);
  const asProblem = investedAsProblem(as, investor);
  if (asProblem) bad(asProblem);
  if (!env.PROOFS) bad("Uploading proof isn't switched on yet. Try again soon.");
  const type = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!PROOF_TYPES[type]) bad("Upload a PDF or a picture (PNG, JPG, WebP or HEIC).");
  if (Number(request.headers.get("content-length") || 0) > PROOF_MAX_BYTES) bad("That file is over 10 MB. Try a smaller one.");
  if (!(await allow(env, `verifyproof:${me.id}`, 10, 86400))) bad("That's a lot of uploads for one day. Try again tomorrow.", "rate_limited");
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (!bytes.length) bad("That file is empty.");
  if (bytes.length > PROOF_MAX_BYTES) bad("That file is over 10 MB. Try a smaller one.");
  const fileHash = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
  const name = clean(url.searchParams.get("name"), 120) || `proof.${PROOF_TYPES[type]}`;
  const vid = crypto.randomUUID(), key = `proofs/${vid}`, t = now();
  await env.PROOFS.put(key, bytes, { httpMetadata: { contentType: type } });
  // A new upload replaces one still waiting.
  const old = (await env.DB.prepare("SELECT id, file_key FROM deal_verifications WHERE deal_id = ? AND method = 'proof' AND status = 'waiting'").bind(deal.id).all()).results;
  for (const o of old) if (o.file_key) await env.PROOFS.delete(o.file_key);
  await env.DB.batch([
    env.DB.prepare("UPDATE deal_verifications SET status = 'canceled', file_key = NULL, decided_at = ? WHERE deal_id = ? AND method = 'proof' AND status = 'waiting'").bind(t, deal.id),
    env.DB.prepare(`INSERT INTO deal_verifications (id, deal_id, member_id, method, file_key, file_name, file_type, file_size, file_hash, status, invested_as, investor_name, created_at)
      VALUES (?, ?, ?, 'proof', ?, ?, ?, ?, ?, 'waiting', ?, ?, ?)`).bind(vid, deal.id, deal.poster_id, key, name, type, bytes.length, fileHash, as, investor || memberNamed(me), t),
  ]);
  await mailAdmins(env, `Proof to check: ${deal.company}`,
    `${memberNamed(me)} uploaded proof that they invested in ${deal.company}. Check it in Admin, under Verify deals. The file is deleted once you decide, or in 14 days.\n\n${RP_ORIGIN}/app#/admin`);
  await notify(env, { type: "changed", what: "deal", id: deal.id });
  return json({ ok: true });
}

// Admin: proofs waiting for a look, and recent No answers from founders.
async function adminVerifications(env) {
  const { results } = await env.DB.prepare(`SELECT v.id, v.deal_id, v.method, v.status, v.file_name, v.file_type, v.file_size, v.created_at, v.decided_at, v.invested_as, v.investor_name,
      d.company, d.website, COALESCE(u.name, u.email) AS member
    FROM deal_verifications v JOIN deals d ON d.id = v.deal_id JOIN users u ON u.id = v.member_id
    WHERE (v.method = 'proof' AND v.status = 'waiting') OR (v.status = 'declined' AND v.decided_at > ?)
    ORDER BY v.created_at`).bind(now() - 30 * 86400).all();
  return json({ verifications: results });
}

async function proofFile(env, vid) {
  const v = await env.DB.prepare("SELECT file_key, file_name, file_type FROM deal_verifications WHERE id = ? AND method = 'proof'").bind(vid).first();
  const obj = v?.file_key && env.PROOFS ? await env.PROOFS.get(v.file_key) : null;
  if (!obj) throw new HttpError(404, "not_found", "That file has been deleted.");
  return new Response(obj.body, { headers: {
    "content-type": v.file_type, "content-disposition": `inline; filename="${String(v.file_name).replace(/[^\w.\- ]/g, "_")}"`,
    "cache-control": "no-store", "x-content-type-options": "nosniff", "content-security-policy": "sandbox", "referrer-policy": "no-referrer" } });
}

async function decideProof(request, env, me, vid) {
  const v = await env.DB.prepare("SELECT * FROM deal_verifications WHERE id = ? AND method = 'proof' AND status = 'waiting'").bind(vid).first();
  if (!v) bad("This proof has already been decided, or it was replaced.");
  const b = await readJson(request);
  if (b.ok !== true && b.ok !== false) bad("Say whether the proof is enough.");
  const reason = clean(b.reason, 300);
  if (b.ok === false && !reason) bad("Add a short reason. The member sees it.");
  const t = now();
  if (v.file_key && env.PROOFS) await env.PROOFS.delete(v.file_key);
  await env.DB.prepare("UPDATE deal_verifications SET status = ?, reason = ?, decided_by = ?, decided_at = ?, file_key = NULL WHERE id = ?")
    .bind(b.ok ? "verified" : "rejected", b.ok ? null : reason, me.id, t, vid).run();
  const deal = await env.DB.prepare("SELECT id, company, poster_id FROM deals WHERE id = ?").bind(v.deal_id).first();
  const sharer = await env.DB.prepare("SELECT email FROM users WHERE id = ? AND status = 'active'").bind(v.member_id).first();
  const link = dealLink(deal.id);
  const after = b.ok ? await passCheck(env, deal.id, "proof_ok_at", v.invested_as, t) : null;
  const okLine = after?.verified_at ? "We checked your proof and the company has confirmed, so the deal now shows as verified. The file has been deleted."
    : "We checked your proof and deleted the file. One more step: a founder at the company confirms the money arrived. Ask one from the deal page.";
  const noLine = `We couldn't check the transfer from that file: ${reason}. The file has been deleted. You can upload another.`;
  if (sharer) await sendMail(env, sharer.email, b.ok ? (after.verified_at ? `${deal.company} is verified` : `Your proof for ${deal.company} is checked`) : `Your proof for ${deal.company} wasn't enough`,
    `${b.ok ? okLine : noLine}\n\n${link}`,
    mailLayout(env.APP_NAME, mailKicker(b.ok ? (after.verified_at ? "Verified" : "Proof checked") : "Not verified yet") + mailTitle(escHtml(deal.company)) +
      mailPara(escHtml(b.ok ? okLine : noLine), 6) + mailBtn(link, "Open the deal")));
  await notify(env, { type: "changed", what: "deal", id: deal.id });
  return json({ ok: true });
}

// Unreviewed proofs are deleted after PROOF_KEEP; unanswered company requests end after COMPANY_ASK_KEEP.
async function expireVerifications(env, t) {
  if (env.PROOFS) {
    const old = (await env.DB.prepare("SELECT id, file_key FROM deal_verifications WHERE method = 'proof' AND status = 'waiting' AND created_at < ? LIMIT 50")
      .bind(t - PROOF_KEEP).all()).results;
    for (const o of old) {
      if (o.file_key) await env.PROOFS.delete(o.file_key);
      await env.DB.prepare("UPDATE deal_verifications SET status = 'expired', file_key = NULL, decided_at = ? WHERE id = ?").bind(t, o.id).run();
    }
  }
  await env.DB.prepare(`UPDATE deal_verifications SET status = 'expired', founder_email = NULL, token_hash = NULL, decided_at = ?
    WHERE method = 'company' AND status IN ('waiting', 'not_yet') AND created_at < ?`).bind(t, t - COMPANY_ASK_KEEP).run();
}

// Files still waiting for a deal or a member that is going away.
async function dropProofFiles(env, where, arg) {
  if (!env.PROOFS) return;
  const { results } = await env.DB.prepare(`SELECT file_key FROM deal_verifications WHERE ${where} = ? AND file_key IS NOT NULL`).bind(arg).all();
  for (const r of results) await env.PROOFS.delete(r.file_key);
}

function cents(v, { required = false, allowZero = false } = {}) {
  if (v === undefined || v === null || v === "") { if (required) bad("Enter an amount."); return null; }
  const n = Math.round(Number(String(v).replace(/[$,\s]/g, "")) * 100);
  if (!Number.isFinite(n) || n < 0 || (!allowZero && n === 0)) bad("Enter a valid dollar amount.");
  if (n > 1e13) bad("That amount looks too large.");
  return n;
}

async function investDeal(request, env, me, id) {
  await loadDeal(env, id);
  const b = await readJson(request);
  const amount = cents(b.amount_usd, { required: true });
  const realized = cents(b.realized_usd, { allowZero: true }) ?? 0;
  const paper = cents(b.paper_usd, { allowZero: true });
  const on = /^\d{4}-\d{2}-\d{2}$/.test(b.invested_on || "") ? b.invested_on : null;
  await env.DB.prepare(
    `INSERT INTO investments (deal_id, member_id, amount_cents, invested_on, realized_cents, paper_cents, note, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(deal_id, member_id) DO UPDATE SET amount_cents=excluded.amount_cents, invested_on=excluded.invested_on,
       realized_cents=excluded.realized_cents, paper_cents=excluded.paper_cents, note=excluded.note, updated_at=excluded.updated_at`
  ).bind(id, me.id, amount, on, realized, paper, clean(b.note, 500), now()).run();
  await notify(env, { type: "changed", what: "deal", id });
  return json({ ok: true });
}

// After a yes: did the member go on to meet the founders? Their call stays locked; this sits beside it.
async function afterYes(request, env, me, id) {
  const call = await env.DB.prepare("SELECT yes FROM scores WHERE deal_id = ? AND member_id = ?").bind(id, me.id).first();
  if (!call || !call.yes) bad("This is only for deals you said yes to.");
  const met = (await readJson(request)).met;
  if (typeof met !== "boolean") bad("Say whether you met the founders.");
  await env.DB.prepare(
    `INSERT INTO after_yes (deal_id, member_id, met, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(deal_id, member_id) DO UPDATE SET met = excluded.met, updated_at = excluded.updated_at`
  ).bind(id, me.id, met ? 1 : 0, now()).run();
  return json({ ok: true });
}

// Of every yes on someone else's deal: how many were made without meeting the founders,
// how many of those went on to meet them, and how many ended in an investment.
async function afterYesStats(env) {
  const { results } = await env.DB.prepare(
    `SELECT s.met AS met_before, a.met AS met_after, i.member_id IS NOT NULL AS invested
     FROM scores s JOIN deals d ON d.id = s.deal_id JOIN users u ON u.id = s.member_id
     LEFT JOIN after_yes a ON a.deal_id = s.deal_id AND a.member_id = s.member_id
     LEFT JOIN investments i ON i.deal_id = s.deal_id AND i.member_id = s.member_id
     WHERE s.yes = 1 AND d.poster_id != s.member_id AND u.demo IS NOT 1 AND u.role != 'observer'`).all();
  const row = () => ({ yes: 0, met_later: 0, not_yet: 0, invested: 0, invested_never_met: 0 });
  const unmet = row(), met = row();
  for (const r of results) {
    const g = r.met_before === 1 ? met : r.met_before === 0 ? unmet : null;
    if (!g) continue;
    g.yes++;
    if (r.invested) g.invested++;
    if (g === unmet) {
      if (r.met_after === 1) g.met_later++;
      else if (r.met_after === 0) g.not_yet++;
      if (r.invested && r.met_after !== 1) g.invested_never_met++;
    }
  }
  return json({ unmet, met, unknown: results.filter((r) => r.met_before == null).length });
}

async function deleteInvestment(env, me, id) {
  await env.DB.prepare("DELETE FROM investments WHERE deal_id = ? AND member_id = ?").bind(id, me.id).run();
  await notify(env, { type: "changed", what: "deal", id });
  return json({ ok: true });
}

// The hunt: conditional pledges
// Each pledge says "I'm in for $X if at least N others are in". A group locks in when every member of it
// has their condition met by the rest of the group. Until then nobody's name or amount is shown to anyone.
function lockableSet(rows) {
  let set = rows.slice();
  for (;;) {
    const keep = set.filter((p) => p.locked_at || p.need_others <= set.length - 1);
    if (keep.length === set.length) return set;
    set = keep;
  }
}

// Whoever brought the deal sets their check first (it needs no one else) and the group fills the rest.
// Their check alone never locks anything: it locks together with the first group that does.
async function settlePledges(env, dealId, ctx) {
  const deal = await env.DB.prepare("SELECT poster_id FROM deals WHERE id = ?").bind(dealId).first();
  const poster = deal && deal.poster_id;
  const { results } = await env.DB.prepare("SELECT * FROM pledges WHERE deal_id = ?").bind(dealId).all();
  const set = lockableSet(results.map((p) => p.member_id === poster ? { ...p, need_others: 0 } : p));
  const fresh = set.filter((p) => !p.locked_at);
  const others = set.filter((p) => p.member_id !== poster);
  if (!fresh.length || !others.length || set.length < 2 && !others.some((p) => p.need_others === 0)) return false;
  const t = now();
  await env.DB.batch(fresh.map((p) => env.DB.prepare("UPDATE pledges SET locked_at = ? WHERE deal_id = ? AND member_id = ?").bind(t, dealId, p.member_id)));
  const job = emailLocked(env, dealId, fresh.map((p) => p.member_id));
  if (ctx) ctx.waitUntil(job); else await job;
  return true;
}

async function emailLocked(env, dealId, freshIds) {
  const deal = await env.DB.prepare("SELECT id, company FROM deals WHERE id = ?").bind(dealId).first();
  const { results } = await env.DB.prepare(`SELECT p.member_id, p.amount_cents, u.email, COALESCE(u.name,u.email) AS name FROM pledges p
    JOIN users u ON u.id = p.member_id WHERE p.deal_id = ? AND p.locked_at IS NOT NULL ORDER BY p.locked_at, p.created_at`).bind(dealId).all();
  const total = results.reduce((a, p) => a + p.amount_cents, 0);
  const money = (c) => "$" + Math.round(c / 100).toLocaleString("en-US");
  const link = dealLink(dealId);
  const list = results.map((p) => `${p.name}: ${money(p.amount_cents)}`).join("\n");
  for (const p of results) {
    const isNew = freshIds.includes(p.member_id);
    await sendMail(env, p.email, `${deal.company} is a go: ${results.length} members are in`,
      `${isNew ? "Enough members said they're in, so your pledge to invest now counts." : "More members just joined your pledge to invest."}\n\n${deal.company}: ${results.length} members, ${money(total)} pledged together.\n${list}\n\nYou've given the others your word. Once you've invested, log it on the deal: ${link}`,
      mailLayout(env.APP_NAME,
        mailKicker(isNew ? "Enough members said they're in" : "More members joined") +
        mailTitle(`${escHtml(deal.company)} is a go`) +
        mailPara(`${results.length} members, ${money(total)} pledged together.`, 8) +
        `<tr><td align="center" style="padding:0 0 16px;font:14px/1.8 Georgia,serif;color:${M_MUTED}">${results.map((r) => `${escHtml(r.name)}: ${money(r.amount_cents)}`).join("<br>")}</td></tr>` +
        mailNote("You've given the others your word. Once you've invested, log it on the deal.", 8) +
        mailBtn(link, "Open the deal"), "", false));
  }
}

async function pledgeSummary(env, me, dealId, posterId) {
  const { results } = await env.DB.prepare(`SELECT p.*, COALESCE(u.name,u.email) AS name FROM pledges p JOIN users u ON u.id = p.member_id WHERE p.deal_id = ?`).bind(dealId).all();
  const isFirst = (p) => p.member_id === posterId;
  const locked = results.filter((p) => p.locked_at).sort((a, b) => (isFirst(b) - isFirst(a)) || a.locked_at - b.locked_at);
  const firstOpen = results.find((p) => isFirst(p) && !p.locked_at) || null;
  const waiting = results.filter((p) => !p.locked_at && !isFirst(p)).sort((a, b) => a.need_others - b.need_others);
  // Smallest number of extra pledges that would lock in some of the waiting ones
  let next = null;
  for (let k = 1; k <= waiting.length; k++) {
    const more = Math.max(0, waiting[k - 1].need_others - (locked.length + (firstOpen ? 1 : 0) + k - 1));
    if (!next || more < next.more || (more === next.more && k > next.would_lock)) next = { more, would_lock: k };
  }
  const mine = results.find((p) => p.member_id === me.id) || null;
  return {
    mine: mine && { amount_cents: mine.amount_cents, need_others: mine.need_others, locked_at: mine.locked_at },
    waiting: waiting.length,
    next,
    first: firstOpen && { member_id: firstOpen.member_id, name: firstOpen.name, amount_cents: firstOpen.amount_cents },
    locked: locked.map((p) => ({ member_id: p.member_id, name: p.name, amount_cents: p.amount_cents, locked_at: p.locked_at, first: isFirst(p) })),
    locked_total: locked.reduce((a, p) => a + p.amount_cents, 0),
  };
}

async function pledgeDeal(request, env, me, id, ctx) {
  const deal = await loadDeal(env, id);
  if (["passed", "dead", "exited"].includes(deal.status)) bad("This deal is closed.");
  const b = await readJson(request);
  const amount = cents(b.amount_usd, { required: true });
  const need = deal.poster_id === me.id ? 0 : Math.max(0, Math.min(20, parseInt(b.need_others, 10) || 0));
  const cur = await env.DB.prepare("SELECT * FROM pledges WHERE deal_id = ? AND member_id = ?").bind(id, me.id).first();
  const t = now();
  if (cur && cur.locked_at) {
    if (amount < cur.amount_cents) bad("Your pledge is locked in. You can raise it, but not lower it.");
    await env.DB.prepare("UPDATE pledges SET amount_cents = ?, updated_at = ? WHERE deal_id = ? AND member_id = ?").bind(amount, t, id, me.id).run();
  } else {
    await env.DB.prepare(`INSERT INTO pledges (deal_id, member_id, amount_cents, need_others, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(deal_id, member_id) DO UPDATE SET amount_cents = excluded.amount_cents, need_others = excluded.need_others, updated_at = excluded.updated_at`)
      .bind(id, me.id, amount, need, t, t).run();
  }
  const lockedNow = await settlePledges(env, id, ctx);
  await notify(env, { type: "changed", what: "deal", id });
  return json({ ok: true, locked: lockedNow });
}

async function withdrawPledge(env, me, id) {
  const cur = await env.DB.prepare("SELECT locked_at FROM pledges WHERE deal_id = ? AND member_id = ?").bind(id, me.id).first();
  if (!cur) return json({ ok: true });
  if (cur.locked_at) bad("Your pledge is locked in, so the others are counting on it. Talk to an admin if something has changed.");
  await env.DB.prepare("DELETE FROM pledges WHERE deal_id = ? AND member_id = ?").bind(id, me.id).run();
  await notify(env, { type: "changed", what: "deal", id });
  return json({ ok: true });
}

const OUTCOMES = ["white_stag", "black_swan", "unicorn", "boar", "fox", "hare", "breakout", "on_track", "struggling", "dead"];
// Nobody grades their own deal. Any member can report how a deal turned out; it counts
// once a second member confirms it, or at once if it links a public source anyone can check.
async function setOutcome(request, env, me, id) {
  const deal = await loadDeal(env, id);
  const b = await readJson(request);
  const clearPending = "pending_outcome = NULL, pending_note = NULL, pending_by = NULL, pending_at = NULL";
  const settle = (outcome, note, by, confirmedBy, source) =>
    env.DB.prepare(`UPDATE deals SET outcome = ?, outcome_note = ?, outcome_at = ?, outcome_by = ?, outcome_confirmed_by = ?, outcome_source = ?, ${clearPending} WHERE id = ?`)
      .bind(outcome, note, now(), by, confirmedBy, source, id).run();

  if (b.action === "confirm") {
    if (!deal.pending_outcome) bad("There's nothing waiting to be confirmed.");
    if (deal.pending_by === me.id) bad("Someone else has to confirm what you reported.");
    await settle(deal.pending_outcome, deal.pending_note, deal.pending_by, me.id, null);
  } else if (b.action === "withdraw") {
    if (deal.pending_by !== me.id && me.role !== "admin") throw new HttpError(403, "forbidden", "Only whoever reported it can withdraw it.");
    await env.DB.prepare(`UPDATE deals SET ${clearPending} WHERE id = ?`).bind(id).run();
  } else if (!b.outcome) {
    if (me.role !== "admin") throw new HttpError(403, "forbidden", "Only an admin can clear a confirmed outcome.");
    await env.DB.prepare(`UPDATE deals SET outcome = NULL, outcome_note = NULL, outcome_at = NULL, outcome_by = NULL, outcome_confirmed_by = NULL, outcome_source = NULL, ${clearPending} WHERE id = ?`).bind(id).run();
    if (deal.outcome) await safeLedger(() => appendLedger(env, "outcome_cleared", `cleared:${id}:${now()}:${crypto.randomUUID()}`, null, { deal: id, by: me.id }));
  } else {
    if (!OUTCOMES.includes(b.outcome)) bad("Pick how it turned out.");
    const note = clean(b.note, 500), source = b.source ? cleanUrl(b.source) : null;
    if (b.source && !source) bad("That link doesn't look right.");
    // A plaque outcome earns the sharer a plaque, so the sharer can't report it, and it needs a public source.
    if (isStag(b.outcome) && deal.poster_id === me.id) bad("Someone else has to report how big a deal you shared became.");
    if (isStag(b.outcome) && !source) bad(`Add a link to a public source showing the ${AMOUNTS[b.outcome]}+ valuation.`);
    if (source) await settle(b.outcome, note, me.id, null, source);
    else if (deal.pending_outcome === b.outcome && deal.pending_by && deal.pending_by !== me.id) await settle(b.outcome, deal.pending_note || note, deal.pending_by, me.id, null);
    else await env.DB.prepare("UPDATE deals SET pending_outcome = ?, pending_note = ?, pending_by = ?, pending_at = ? WHERE id = ?").bind(b.outcome, note, me.id, now(), id).run();
  }
  await recordOutcome(env, id);
  await notify(env, { type: "changed", what: "deal", id });
  await notify(env, { type: "changed", what: "members" });
  return json({ ok: true });
}

async function addUpdate(request, env, me, id) {
  await loadDeal(env, id);
  const body = clean((await readJson(request)).body, 4000);
  if (!body) bad("Write something first.");
  await env.DB.prepare("INSERT INTO deal_updates (id, deal_id, member_id, body, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(crypto.randomUUID(), id, me.id, body, now()).run();
  await notify(env, { type: "changed", what: "deal", id });
  return json({ ok: true });
}


// Report and block
// Anyone signed in can report something posted on the site; admins get an email at once
// and act within 24 hours. Blocking is the person's own choice (I8): what the blocked
// member posts stops showing for them, and it can be undone from that member's page.

async function blockedIds(env, me) {
  const { results } = await env.DB.prepare("SELECT blocked_id FROM blocks WHERE user_id = ?").bind(me.id).all();
  return new Set(results.map((r) => r.blocked_id));
}

async function blockMember(env, me, id, on) {
  if (id === me.id) bad("You can't block yourself.");
  if (on) {
    const them = await env.DB.prepare("SELECT id FROM users WHERE id = ?").bind(id).first();
    if (!them) throw new HttpError(404, "not_found", "Member not found.");
    await env.DB.prepare("INSERT OR IGNORE INTO blocks (user_id, blocked_id, created_at) VALUES (?, ?, ?)").bind(me.id, id, now()).run();
  } else await env.DB.prepare("DELETE FROM blocks WHERE user_id = ? AND blocked_id = ?").bind(me.id, id).run();
  return json({ ok: true, blocked: on });
}

const REPORT_KINDS = { deal: "a deal", update: "an update", call: "a call", investment: "an investment note", member: "a member" };

async function report(request, env, me) {
  const b = await readJson(request);
  const kind = b.kind, id = clean(b.id, 64), dealId = clean(b.deal, 64), reason = clean(b.reason, 1000);
  if (!REPORT_KINDS[kind] || !id) bad("Nothing to report.");
  if (!(await allow(env, `report:${me.id}`, 20, 86400))) return json({ error: "rate_limited", message: "That's a lot of reports today. Please email us instead." }, 429);
  // Who posted it, what it says, and where to find it
  const one = (sql, ...v) => env.DB.prepare(sql).bind(...v).first();
  let row = null, link = "https://staghunts.com/app";
  if (kind === "deal") { row = await one("SELECT poster_id AS about, company || ': ' || COALESCE(one_liner, '') AS text FROM deals WHERE id = ?", id); link += `#/deals/${id}`; }
  if (kind === "update") { row = await one("SELECT member_id AS about, body AS text, deal_id FROM deal_updates WHERE id = ?", id); if (row) link += `#/deals/${row.deal_id}`; }
  if (kind === "call") { row = await one("SELECT member_id AS about, why AS text FROM scores WHERE deal_id = ? AND member_id = ?", dealId, id); link += `#/deals/${dealId}`; }
  if (kind === "investment") { row = await one("SELECT member_id AS about, note AS text FROM investments WHERE deal_id = ? AND member_id = ?", dealId, id); link += `#/deals/${dealId}`; }
  if (kind === "member") { row = await one("SELECT id AS about, COALESCE(headline, '') || ' ' || COALESCE(bio, '') AS text FROM users WHERE id = ?", id); link += `#/members/${id}`; }
  if (!row) throw new HttpError(404, "not_found", "That's no longer here.");
  const target = kind === "call" || kind === "investment" ? `${dealId}:${id}` : id;
  await env.DB.prepare("INSERT INTO reports (id, reporter_id, kind, target_id, about_id, reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(crypto.randomUUID(), me.id, kind, target, row.about, reason || null, now()).run();
  const about = await one("SELECT COALESCE(name, email) AS name, email FROM users WHERE id = ?", row.about);
  const by = me.name || me.email, text = clean(row.text, 1500) || "(no text)";
  await emailAdmins(env, `Stag Hunt: ${by} reported ${REPORT_KINDS[kind]}`,
    `${by} <${me.email}> reported ${REPORT_KINDS[kind]} by ${about?.name} <${about?.email}>.\n\nWhat it says:\n${text}\n\nWhy:\n${reason || "(no reason given)"}\n\n${link}\n\nPlease look within 24 hours: remove it if it breaks the house rules, and remove the member if needed.`,
    mailKicker("Report") + mailTitle(`${escHtml(by)} reported ${REPORT_KINDS[kind]}`) + mailNote(`Posted by ${escHtml(about?.name || "")} · ${escHtml(about?.email || "")}`) +
    `<tr><td align="center" style="padding:0 0 16px;font:16px/1.65 Georgia,serif;color:#33382F;white-space:pre-wrap">${escHtml(text)}</td></tr>` +
    `<tr><td align="center" style="padding:0 0 16px;font:15px/1.6 Georgia,serif;color:#5A6072;white-space:pre-wrap">Why: ${escHtml(reason || "No reason given")}</td></tr>` +
    `<tr><td align="center" style="padding:0 0 16px;font:15px/1.6 Georgia,serif;color:#5A6072">Please look within 24 hours.</td></tr>` +
    mailBtn(link, "Open it"));
  return json({ ok: true });
}

// Account requests go to every admin, regardless of their email settings
async function emailAdmins(env, subject, text, rows, exceptId) {
  const { results } = await env.DB.prepare("SELECT id, email FROM users WHERE status = 'active' AND role = 'admin'").all();
  for (const a of results) if (a.id !== exceptId) await sendMail(env, a.email, subject, text, mailLayout(env.APP_NAME, rows, " Sent to admins.", false));
}

// Export (the "shared sheet")

async function exportCsv(env, me) {
  const results = (await env.DB.prepare(DEAL_LIST_SQL + " ORDER BY d.created_at").all()).results.filter((d) => fits(me, d));
  const inv = (await env.DB.prepare(
    "SELECT i.deal_id, COALESCE(u.name,u.email) AS name, i.amount_cents FROM investments i JOIN users u ON u.id = i.member_id").all()).results;
  const byDeal = {};
  for (const i of inv) (byDeal[i.deal_id] ||= []).push(`${i.name} ($${(i.amount_cents / 100).toLocaleString("en-US")})`);
  // Average of each question (ten-question scores only; older five-question scores still count in the total)
  const avgs = Object.fromEntries((await env.DB.prepare(
    `SELECT deal_id, ${SCORE_KEYS.map((k) => `AVG(${k}) AS ${k}`).join(", ")} FROM scores GROUP BY deal_id`).all()).results.map((a) => [a.deal_id, a]));
  const cols = ["Date", "Company", "Posted by", "How found", "Round", "Raise", "Cap", "Discount", "Min check",
    "Team", "Problem", "Product", "Market", "Competition", "Business model", "Growth", "Retention", "Timing", "Outcome", "Avg total /100", "Yes", "Calls",
    "Invested by", "Total invested ($)", "Status", "Why now", "Disclosure", "Who pays", "Numbers so far", "How they get customers", "Competition", "End state", "Flywheel", "Next goal", "Blocker"];
  const rows = results.map((d) => [
    new Date(d.created_at * 1000).toISOString().slice(0, 10), d.company, d.poster_name, d.how_found, d.round_type, d.raise_amount, d.valuation_cap, d.discount, d.min_check,
    ...SCORE_KEYS.map((k) => fmt1(avgs[d.id] && avgs[d.id][k])), fmt1(d.avg_total), d.yes_count, d.score_count,
    (byDeal[d.id] || []).join("; "), (d.invested_cents / 100).toFixed(2), d.status, d.why_now, d.disclosure, d.customers, d.traction, d.acquisition, d.competition, d.end_state, d.flywheel, d.next_goal, d.blocker,
  ]);
  const csv = [cols, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="stag-hunt-deals-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "no-store" } });
}
const fmt1 = (v) => (v === null || v === undefined ? "" : Number(v).toFixed(1));
const csvCell = (v) => { const s = v === null || v === undefined ? "" : String(v); return /[",\r\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? "'" : "") + s.replace(/"/g, '""')}"` : s; };

// Helpers

async function cleanup(env) {
  const t = now();
  try { await purgeFounderData(env, t); } catch (e) { console.log("purgeFounderData", e && e.message); }
  try { await expireVerifications(env, t); } catch (e) { console.log("expireVerifications", e && e.message); }
  await env.DB.batch([
    env.DB.prepare("DELETE FROM login_codes WHERE expires_at < ?").bind(t),
    env.DB.prepare("DELETE FROM founder_codes WHERE created_at < ?").bind(t - 86400),
    env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(t),
    env.DB.prepare("DELETE FROM rate_limits WHERE expires_at < ?").bind(t),
    env.DB.prepare("DELETE FROM deal_views WHERE at < ?").bind(t - 365 * 86400),
    env.DB.prepare("UPDATE help_calls SET ip_hash = NULL WHERE created_at < ? AND ip_hash IS NOT NULL").bind(t - 7 * 86400),
    env.DB.prepare("DELETE FROM help_calls WHERE created_at < ?").bind(t - 400 * 86400),
    env.DB.prepare("DELETE FROM page_views WHERE day < ?").bind(new Date((t - 400 * 86400) * 1000).toISOString().slice(0, 10)),
    // Recordings, their transcripts and pitch links last REC_KEEP_DAYS.
    env.DB.prepare("DELETE FROM rec_segments WHERE rec_id IN (SELECT id FROM recordings WHERE created_at < ?)").bind(t - REC_KEEP_DAYS * 86400),
    env.DB.prepare("DELETE FROM recordings WHERE created_at < ?").bind(t - REC_KEEP_DAYS * 86400),
  ]);
}

// Privacy: keep founders' data only as long as it is needed.
// A spoken interview that never became an application: after REC_KEEP_DAYS its recording is deleted at
// ElevenLabs, and our transcript, drafted answers and IP hash are cleared (the row stays for the cost count).
// An application no member took within APP_KEEP_DAYS is deleted, with its interview, here and at ElevenLabs.
async function elDeleteConv(env, cid) {
  if (!cid || !env.ELEVENLABS_API_KEY) return true;
  const r = await fetch(EL_API + "/conversations/" + encodeURIComponent(cid), { method: "DELETE", headers: { "xi-api-key": env.ELEVENLABS_API_KEY } });
  return r.ok || r.status === 404;
}
async function purgeFounderData(env, t) {
  const elDelete = (cid) => elDeleteConv(env, cid);
  const clear = (id) => env.DB.prepare("UPDATE interviews SET transcript = NULL, fields = NULL, ip_hash = NULL, conversation_id = NULL WHERE id = ?").bind(id);
  const unsent = (await env.DB.prepare(`SELECT id, conversation_id FROM interviews
      WHERE created_at < ? AND (transcript IS NOT NULL OR fields IS NOT NULL OR ip_hash IS NOT NULL OR conversation_id IS NOT NULL)
      AND NOT EXISTS (SELECT 1 FROM applications a WHERE a.interview_id = interviews.id) LIMIT 40`).bind(t - REC_KEEP_DAYS * 86400).all()).results;
  for (const iv of unsent) if (await elDelete(iv.conversation_id)) await clear(iv.id).run();
  const old = (await env.DB.prepare(`SELECT a.id, a.interview_id, i.conversation_id FROM applications a LEFT JOIN interviews i ON i.id = a.interview_id
      WHERE a.status IN ('open','replaced') AND a.claimed_by IS NULL AND a.deal_id IS NULL AND a.created_at < ?
      AND NOT EXISTS (SELECT 1 FROM deals d WHERE d.application_id = a.id) LIMIT 40`).bind(t - APP_KEEP_DAYS * 86400).all()).results;
  for (const a of old) {
    if (!(await elDelete(a.conversation_id))) continue;
    const ops = [env.DB.prepare("DELETE FROM app_updates WHERE application_id = ?").bind(a.id), env.DB.prepare("DELETE FROM app_founders WHERE application_id = ?").bind(a.id), env.DB.prepare("DELETE FROM applications WHERE id = ?").bind(a.id)];
    if (a.interview_id) ops.unshift(clear(a.interview_id));
    await env.DB.batch(ops);
  }
}

// Each key keeps its own window: the row expires when its window ends, so cleanup never resets a cap early.
async function allow(env, key, limit, windowSecs) {
  const t = now();
  const row = await env.DB.prepare(
    `INSERT INTO rate_limits (key, count, window_start, expires_at) VALUES (?1, 1, ?2, ?2 + ?3)
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN rate_limits.window_start < ?2 - ?3 THEN 1 ELSE rate_limits.count + 1 END,
       window_start = CASE WHEN rate_limits.window_start < ?2 - ?3 THEN ?2 ELSE rate_limits.window_start END,
       expires_at = CASE WHEN rate_limits.window_start < ?2 - ?3 THEN ?2 ELSE rate_limits.window_start END + ?3
     RETURNING count`
  ).bind(key, t, windowSecs).first();
  return row.count <= limit;
}

function clean(v, max) {
  if (v === undefined || v === null) return null;
  const s = String(v).replace(/\u0000/g, "").trim().slice(0, max);
  return s || null;
}
function cleanUrl(v) {
  const s = clean(v, 300);
  if (!s) return null;
  const withProto = /^https?:\/\//i.test(s) ? s : "https://" + s;
  try { const u = new URL(withProto); return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null; } catch { return null; }
}
function sameOrigin(request, url) { const o = request.headers.get("Origin"); return !o || o === url.origin; }
function normalizeEmail(v) { const e = String(v || "").trim().toLowerCase(); return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? e : null; }
function sixDigits() { const a = new Uint32Array(1); let n; do { crypto.getRandomValues(a); n = a[0]; } while (n >= 4294000000); return String(n % 1000000).padStart(6, "0"); }
function randomToken() { return b64url(crypto.getRandomValues(new Uint8Array(32))); }
async function sha256(s) { const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join(""); }
function timingSafeEqual(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
function getCookie(request, name) { const m = (request.headers.get("Cookie") || "").match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`)); return m ? m[1] : null; }

// Recordings (/api/rec): a member records a call with a founder
// Audio is never stored. Each minute arrives as a small WAV, is transcribed
// right away, and only the text is kept: visible only to the member who
// recorded it, deleted when the deal is posted or after REC_KEEP_DAYS.
const REC_KEEP_DAYS = 7;
const APP_KEEP_DAYS = 365;   // founder applications no member took are deleted after a year
const REC_MAX_SEGMENTS = 240; // four hours of one-minute pieces
const DRAFT_FIELDS = {
  company: [80, "The company's name."],
  website: [300, "The company's website, only if said out loud."],
  sector: [80, "The space they're in, in two or three words (e.g. fintech, climate, dev tools)."],
  one_liner: [400, "What the company does, explained plainly in one or two sentences."],
  customers: [400, "Who pays the company and how much (price, plan, contract size). 'No one yet' if the founder says so."],
  traction: [400, "The numbers so far, as stated: paying customers, revenue, users, monthly growth, and how many customers come back or stay."],
  acquisition: [400, "How the company gets customers today: the channels and what a customer costs to win, as the founder describes it."],
  competition: [400, "Who else solves this problem, including what customers do today instead, and why the founder says they win."],
  end_state: [300, "If they win, what they would own. The specific end state the founder describes."],
  flywheel: [300, "The loop that makes them stronger as they grow, written as a chain like 'more X → more Y → more X'. Empty if the founder didn't describe one."],
  next_goal: [300, "The next milestone the founder is chasing right now."],
  blocker: [300, "What the founder says stands between them and that next milestone."],
  why_now: [600, "Why the founder says the timing is right now."],
  round_type: [40, "One of: SAFE, Convertible note, Priced round, Private equity, Real estate, Private credit, Other. A fund or anything else is Other. Empty if not said."],
  raise_amount: [80, "How much they're raising, e.g. $1.5M."],
  valuation_cap: [80, "The valuation cap, e.g. $12M post."],
  discount: [80, "The discount, e.g. 20%."],
  min_check: [80, "The smallest check they take."],
  deadline: [40, "When the round closes."],
};
const DRAFT_SYSTEM = `You read the transcript of a conversation between an investor and a startup founder. Fill in facts about the startup using only what was actually said, in plain words, staying close to the founder's own wording.
Rules:
- If something was not clearly said, return an empty string for it. Never guess or infer.
- Never give opinions, judgments or ratings of the company, team or market.
- Keep each answer to one or two short sentences.
- Write every field in English, whatever language was spoken. Keep names, numbers and currencies exactly as said.
Fields:
${Object.entries(DRAFT_FIELDS).map(([k, [, d]]) => `- ${k}: ${d}`).join("\n")}`;

function toBase64(buf) {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
// Each account's daily ceiling on the paid AI steps (transcribing and drafting), so a free account can't run up the bill.
const AI_DAILY = { rec: 20, seg: 600, draft: 60 };
async function aiBudget(env, me, what) {
  if (!(await allow(env, `ai-${what}:${me.id}`, AI_DAILY[what], 86400)))
    throw new HttpError(429, "rate_limited", "You've reached today's limit for recording and drafting. Try again tomorrow.");
}
async function myRecording(env, me, id) {
  const r = await env.DB.prepare("SELECT * FROM recordings WHERE id = ? AND member_id = ?").bind(id, me.id).first();
  if (!r) throw new HttpError(404, "not_found", "That recording is gone. Recordings are deleted after 7 days or once the deal is shared.");
  return r;
}
async function startRecording(request, env, me) {
  if (!env.AI) throw new HttpError(503, "no_ai", "Recording isn't set up yet.");
  const b = await readJson(request);
  if (b.consent !== true) bad("Confirm the founder knows you're recording and agreed.");
  await aiBudget(env, me, "rec");
  const id = crypto.randomUUID(), t = now();
  await env.DB.prepare("INSERT INTO recordings (id, member_id, consent_at, created_at) VALUES (?, ?, ?, ?)").bind(id, me.id, t, t).run();
  return json({ id });
}
async function addSegment(request, env, me, id, n) {
  await myRecording(env, me, id);
  await aiBudget(env, me, "seg");
  return saveSegment(request, env, id, n, REC_MAX_SEGMENTS);
}
async function saveSegment(request, env, id, n, max) {
  if (n < 0 || n >= max) bad("This recording is too long.");
  const buf = await request.arrayBuffer();
  if (buf.byteLength < 1000) return json({ ok: true, chars: 0 });
  if (buf.byteLength > 8_000_000) bad("That piece of audio is too large.");
  const res = await env.AI.run("@cf/openai/whisper-large-v3-turbo", { audio: toBase64(buf) });
  const text = String(res?.text || "").trim();
  await env.DB.prepare("INSERT INTO rec_segments (rec_id, n, text) VALUES (?, ?, ?) ON CONFLICT(rec_id, n) DO UPDATE SET text = excluded.text")
    .bind(id, n, text).run();
  return json({ ok: true, chars: text.length });
}
// Second pass: everything else the call can answer, including the investor's
// own side (how they found it, any connection). Never scores.
const FILL_FIELDS = {
  how_found: [1000, "How the investor came to know this founder or company, if it comes up in the conversation (an introduction, a shared school or job, an event). Written from the investor's side, starting with a verb or 'Through'."],
  disclosure: [600, "Any connection the investor mentions having to the company: friend of the founder, advisor, employee, existing investor. Empty if none is mentioned."],
  ...DRAFT_FIELDS,
};
const FILL_SYSTEM = DRAFT_SYSTEM.split("\nFields:")[0] + `
- The investor is the person who recorded the call. For how_found and disclosure, use what either person said about how they know each other.
Fields:
${Object.entries(FILL_FIELDS).map(([k, [, d]]) => `- ${k}: ${d}`).join("\n")}`;

async function recTranscript(env, me, id) {
  await myRecording(env, me, id);
  const { results } = await env.DB.prepare("SELECT text FROM rec_segments WHERE rec_id = ? ORDER BY n").bind(id).all();
  const transcript = results.map((s) => s.text).filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  if (transcript.length < 80) bad("We didn't catch enough of the conversation to draft anything. You can still fill in the deal by hand.");
  await aiBudget(env, me, "draft");
  return transcript;
}
const REC_LIMIT = 60000; // about 15k tokens
// Every piece of writing and translating on the site goes straight to
// Claude through Anthropic's API (secret ANTHROPIC_API_KEY). No Mastra, no other models. Speech-to-text stays on
// Whisper, because Claude doesn't take audio. Claude answers by filling one tool's fields, so the shape is always JSON.
// Logs only the status code, never the prompt, the transcript or the answer.
const CLAUDE_DRAFT = "claude-sonnet-5-5";   // drafts from calls and interviews
const CLAUDE_QUICK = "claude-haiku-5-5";    // translation and the what's-changed note on reapply
async function claudeJson(env, { model, system, user, schema, maxTokens }) {
  if (!env.ANTHROPIC_API_KEY) throw new HttpError(503, "no_ai", "Drafting isn't set up yet. You can fill this in by hand.");
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    // Claude 5.5 models refuse temperature and a forced tool, so the tool is strict (its input must match the schema)
    // and the prompt says to always answer with it. Low effort: these are extraction jobs, not hard thinking.
    body: JSON.stringify({ model, max_tokens: maxTokens, system: system + "\n\nAlways give your answer by calling the answer tool, once.",
      tools: [{ name: "answer", description: "Give the answer.", strict: true, input_schema: { ...schema, additionalProperties: false } }],
      tool_choice: { type: "auto" }, output_config: { effort: "low" },
      messages: [{ role: "user", content: user }] }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!r.ok) { console.error("claude", r.status); const e = new Error("claude_" + r.status); e.status = r.status; throw e; }
  const out = await r.json();
  const use = (out.content || []).find((c) => c.type === "tool_use");
  return use && typeof use.input === "object" ? use.input : {};
}
async function extractFields(env, transcript, fields, system, model = CLAUDE_DRAFT) {
  const schema = { type: "object", properties: Object.fromEntries(Object.keys(fields).map((k) => [k, { type: "string" }])), required: Object.keys(fields) };
  let f = {};
  try { f = await claudeJson(env, { model, system, user: "Transcript:\n" + transcript.slice(0, REC_LIMIT), schema, maxTokens: 8000 }); }
  catch (e) { if (e instanceof HttpError) throw e; throw new HttpError(502, "ai_failed", "The draft didn't come through. Try again, or fill it in by hand."); }
  return keepSaid(f, fields);
}
// Answers that mean "not said", in English and the languages the interviewer hears most.
const NOT_SAID = /^(n\/?a|-+|none|unknown|empty|not (mentioned|stated|said|discussed|specified|given|provided)|no (mencionad[oa]|especificad[oa]|indicad[oa])|desconocid[oa]|ninguno|não (mencionad[oa]|informad[oa]|especificad[oa])|nenhum|desconhecid[oa]|non (mentionn[ée]e?|précisé|indiqué|specificat[oa]|menzionat[oa])|inconnu|aucun|nicht (erwähnt|angegeben|genannt)|unbekannt|keine?|niet (vermeld|genoemd)|onbekend|geen|nessun[oa]?|sconosciut[oa]|未提及|未提到|未说明|不详|无|言及なし|不明|なし|언급\s?없음|알 수 없음|없음|غير مذكور|غير معروف|لا يوجد|не (указан[оа]?|упомянут[оа]?)|неизвестно|нет|belirtilmedi|bilinmiyor|yok|tidak (disebutkan|diketahui)|không (đề cập|rõ)|nie (podano|wspomniano)|brak|उल्लेख नहीं|ज्ञात नहीं|नहीं बताया)[.。]?$/i;
function keepSaid(f, fields) {
  const got = {};
  for (const [k, [max]] of Object.entries(fields)) {
    const v = typeof f?.[k] === "string" ? f[k].trim() : "";
    if (!v || NOT_SAID.test(v)) continue;
    if (k === "round_type" && !ROUND_TYPES.includes(v)) continue;
    got[k] = v.slice(0, max);
  }
  return got;
}
async function draftFromRecording(env, me, id) {
  const transcript = await recTranscript(env, me, id);
  const draft = await extractFields(env, transcript, DRAFT_FIELDS, DRAFT_SYSTEM);
  // The founder facts too, as the form's values (sector as its key)
  const fa = await filterAnswers(env, transcript);
  if (fa.sector) { const k = Object.keys(SECTORS).find((x) => SECTORS[x] === fa.sector); if (k) draft.sector_key = k; delete fa.sector; }
  Object.assign(draft, fa);
  return json({ draft, transcript, truncated: transcript.length > REC_LIMIT });
}
async function fillFromRecording(env, me, id) {
  const transcript = await recTranscript(env, me, id);
  const fields = await extractFields(env, transcript, FILL_FIELDS, FILL_SYSTEM);
  return json({ fields });
}
async function deleteRecording(env, me, id) {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM rec_segments WHERE rec_id IN (SELECT id FROM recordings WHERE id = ? AND member_id = ?)").bind(id, me.id),
    env.DB.prepare("DELETE FROM recordings WHERE id = ? AND member_id = ?").bind(id, me.id),
  ]);
  return json({ ok: true });
}

// Pitch links
// Instead of recording in person, a member sends the founder a link. The founder
// agrees to be recorded and pitches out loud on their own phone, whenever suits
// them. It lands with the member as a recording like any other: same transcript,
// same draft, same 7 days. The link is the only key, so it's long and random.
const PITCH_MAX_SEGMENTS = 30;  // thirty minutes
const PITCH_OPEN_LINKS = 20;     // waiting links a member can have at once

async function createPitchLink(request, env, me) {
  if (!env.AI) throw new HttpError(503, "no_ai", "Recording isn't set up yet.");
  const b = await readJson(request);
  const founder = String(b.founder || "").trim().slice(0, 80);
  const t = now(), old = t - REC_KEEP_DAYS * 86400;
  const open = (await env.DB.prepare("SELECT COUNT(*) AS n FROM recordings WHERE member_id = ? AND link IS NOT NULL AND done_at IS NULL AND created_at >= ?").bind(me.id, old).first()).n;
  if (open >= PITCH_OPEN_LINKS) bad(`You have ${PITCH_OPEN_LINKS} links still waiting. Remove some you don't need, then make a new one.`);
  const id = crypto.randomUUID(), link = randomToken();
  await env.DB.prepare("INSERT INTO recordings (id, member_id, consent_at, created_at, link, founder) VALUES (?, ?, 0, ?, ?, ?)")
    .bind(id, me.id, t, link, founder || null).run();
  return json({ id });
}
async function listPitchLinks(env, me) {
  const { results } = await env.DB.prepare(`SELECT r.id, r.link, r.founder, r.created_at, r.consent_at, r.done_at,
      (SELECT COUNT(*) FROM rec_segments s WHERE s.rec_id = r.id) AS minutes
    FROM recordings r WHERE r.member_id = ? AND r.link IS NOT NULL AND r.created_at >= ? ORDER BY r.created_at DESC`)
    .bind(me.id, now() - REC_KEEP_DAYS * 86400).all();
  return json({ links: results.map(({ link, consent_at, ...r }) => ({ ...r, started: consent_at > 0, url: `https://staghunts.com/pitch/#${link}`, expires_at: r.created_at + REC_KEEP_DAYS * 86400 })) });
}
async function pitchByLink(env, link) {
  const r = await env.DB.prepare(`SELECT r.*, u.name AS member_name FROM recordings r JOIN users u ON u.id = r.member_id
    WHERE r.link = ? AND r.created_at >= ?`).bind(link, now() - REC_KEEP_DAYS * 86400).first();
  if (!r) throw new HttpError(404, "not_found", "This link has expired or was removed. Ask the investor who sent it for a new one.");
  return r;
}
async function getPitch(env, link) {
  const r = await pitchByLink(env, link);
  return json({ member: r.member_name || "A Stag Hunt member", founder: r.founder || "", done: !!r.done_at, minutes: PITCH_MAX_SEGMENTS });
}
async function startPitch(request, env, link) {
  const r = await pitchByLink(env, link);
  if (r.done_at) bad("You've already sent your pitch. Thank you.");
  if ((await readJson(request)).consent !== true) bad("Agree to be recorded to start.");
  if (!(await allow(env, `pitch:${r.id}`, 6, 86400))) bad("You've started over a few times today. Try again tomorrow, or reply to the investor who sent the link.");
  // Starting again clears an earlier attempt, so only the take the founder sends counts.
  await env.DB.batch([
    env.DB.prepare("DELETE FROM rec_segments WHERE rec_id = ?").bind(r.id),
    env.DB.prepare("UPDATE recordings SET consent_at = ? WHERE id = ?").bind(now(), r.id),
  ]);
  return json({ ok: true });
}
async function addPitchSegment(request, env, link, n) {
  const r = await pitchByLink(env, link);
  if (r.done_at) bad("You've already sent your pitch.");
  if (!r.consent_at) bad("Agree to be recorded to start.");
  // A link allows six takes a day (startPitch), so this is the most audio it can ever need.
  if (!(await allow(env, `pitch-seg:${r.id}`, PITCH_MAX_SEGMENTS * 6, 86400))) bad("This link has recorded as much as it can today. Try again tomorrow.");
  return saveSegment(request, env, r.id, n, PITCH_MAX_SEGMENTS);
}
async function finishPitch(env, ctx, link) {
  const r = await pitchByLink(env, link);
  if (r.done_at) return json({ ok: true });
  if (!r.consent_at) bad("Agree to be recorded to start.");
  const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM rec_segments WHERE rec_id = ? AND length(text) > 0").bind(r.id).first();
  if (!n) bad("We didn't hear anything yet. Check that your microphone is allowed, then try again.");
  await env.DB.prepare("UPDATE recordings SET done_at = ? WHERE id = ?").bind(now(), r.id).run();
  ctx.waitUntil(emailPitchIn(env, r));
  return json({ ok: true });
}
async function emailPitchIn(env, r) {
  const m = await env.DB.prepare("SELECT email, name FROM users WHERE id = ? AND status = 'active'").bind(r.member_id).first();
  if (!m) return;
  const who = r.founder || "The founder";
  const link = "https://staghunts.com/app#/record";
  const text = `${who} recorded a pitch for you. Open it to draft the deal from what they said, check it, and share it with the hunt you pick.\n\n${link}\n\nOnly you can see the transcript. It's deleted when you share the deal, or after 7 days.`;
  await sendMail(env, m.email, `${who}'s pitch is in`, text, mailLayout(env.APP_NAME,
    mailTitle(`${escHtml(who)}'s pitch is in`) +
    mailPara("Draft the deal from what they said, check it, and share it with the hunt you pick.") +
    mailBtn(link, "Open the pitch") +
    mailNote("Only you can see the transcript. It's deleted when you share the deal, or after 7 days.", 0), "", false));
}

// The AI interviewer on /apply
// A founder can pitch out loud to an AI interviewer (ElevenLabs) instead of typing.
// It drafts their application from the conversation; they check it and send it like
// any other. The AI never judges the company: members still decide, each alone.
// Spending is capped by INTERVIEW_BUDGET_USD a month; past it, /apply shows only the form.
const INTERVIEW_HOLD_USD = 2;                     // the most one interview can cost (20 minutes at about 10 cents)
const INTERVIEW_USD_PER_MIN = 0.1;                // used only if ElevenLabs doesn't report the cost
const EL_API = "https://api.elevenlabs.io/v1/convai";
const elFetch = (env, path) => fetch(EL_API + path, { headers: { "xi-api-key": env.ELEVENLABS_API_KEY } });

function tierFromCheck(s) {
  const m = String(s || "").replace(/,/g, "").match(/\$?\s*(\d+(?:\.\d+)?)\s*(k|thousand|m|mm|million)?\b/i);
  if (!m) return null;
  const n = Number(m[1]) * ({ k: 1e3, thousand: 1e3, m: 1e6, mm: 1e6, million: 1e6 }[(m[2] || "").toLowerCase()] || 1);
  return n >= 1 && n <= 1e10 ? Math.round(n) : null;
}
async function interviewAvailable(env) {
  if (!env.ELEVENLABS_API_KEY || !env.INTERVIEW_AGENT_ID) return false;
  const d = new Date(), monthStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000;
  // A start holds the full cost for 15 minutes; one never finished after that counts a quarter
  // (most are someone who left before talking), so a few walk-aways can't switch it off for the month.
  const spent = (await env.DB.prepare(`SELECT COALESCE(SUM(CASE WHEN duration_secs IS NULL AND created_at < ?2 THEN 0.25 ELSE cost_usd END), 0) AS s
    FROM interviews WHERE created_at >= ?1`).bind(monthStart, now() - 900).first()).s;
  return spent + INTERVIEW_HOLD_USD <= Number(env.INTERVIEW_BUDGET_USD || 0);
}
// Before the interview or the typed form, a founder ticks (a) how their pitch is shared and
// (b) the build-not-extract standard, both required. Each answer is kept with the time it was given.
// Stag Hunt Data is a condition of applying, shown as a
// plain note, so every new application has data_ok = 1. Rows saved earlier keep their answer: data_ok = 0 stays out of Data.
const CONSENT_MISSING = "Tick the first two boxes under Before you start.";
function consentRow(b) {
  const t = now();
  return { consent_sharing_at: t, consent_standard_at: t, data_ok: 1, data_ok_at: t };
}
async function startInterview(request, env, ctx) {
  const ip = clientIp(request);
  if (!(await founderEmail(request, env))) return NEED_EMAIL();   // No interview (or credits spent) without a confirmed email
  const cb = (await readJson(request)) || {};
  if (cb.consent_sharing !== true || cb.consent_standard !== true) return json({ error: "consent_missing", message: CONSENT_MISSING }, 400);
  if (!(await interviewAvailable(env))) return json({ error: "unavailable", message: "The interviewer is resting for now. The form below works the same." }, 503);
  if (!(await allow(env, `interview:${ip}`, 2, 3600))) return json({ error: "rate_limited", message: "You've started two interviews in the last hour. Use the form below, or try again later." }, 429);
  // A WebRTC token too (over the signed link, the interviewer stopped mid-question when it heard its own
  // voice and room noise as speech). WebRTC has far stronger echo cancellation; the signed link stays as fallback.
  const agent = encodeURIComponent(env.INTERVIEW_AGENT_ID);
  const [r, t] = await Promise.all([elFetch(env, `/conversation/get-signed-url?agent_id=${agent}`), elFetch(env, `/conversation/token?agent_id=${agent}`)]);
  const { signed_url } = r.ok ? await r.json() : {};
  const { token } = t.ok ? await t.json().catch(() => ({})) : {};
  if (!signed_url) ctx.waitUntil(interviewAlert(env, "elevenlabs"));
  if (!signed_url) return json({ error: "unavailable", message: "The interviewer isn't answering right now. The form below works the same." }, 503);
  const id = crypto.randomUUID();
  const c = consentRow(cb);
  await env.DB.prepare("INSERT INTO interviews (id, ip_hash, cost_usd, created_at, consent_sharing_at, consent_standard_at, data_ok, data_ok_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(id, await sha256("iv:" + ip), INTERVIEW_HOLD_USD, now(), c.consent_sharing_at, c.consent_standard_at, c.data_ok, c.data_ok_at).run();
  // On a firm's link the interviewer speaks for that firm and skips the raise-type question when the firm
  // invests in one kind only. The page passes these on; only an approved firm's own name and kinds are used.
  const slug = new URL(request.url).searchParams.get("firm");
  const firmRow = slug && /^[a-z0-9-]{1,40}$/.test(slug)
    ? await env.DB.prepare("SELECT * FROM firm_links WHERE slug = ? AND approved_at IS NOT NULL").bind(slug).first() : null;
  // A full link (its plan's applications used this month) interviews for all members, as its page says.
  const firm = firmRow && !isFull(firmRow, await firmUsed(env, firmRow.user_id)) ? firmRow : null;
  const vars = interviewVars(firm);
  // Applying again, the interviewer gets a short
  // summary of the founder's last application, opens with "welcome back" and asks only what has changed.
  const again = new URL(request.url).searchParams.get("again");
  const prev = !firm && again && /^[0-9a-f-]{36}$/.test(again)
    ? await (async (e) => env.DB.prepare("SELECT a.* FROM applications a WHERE a.id = ? AND (a.founder_email = ? OR a.id IN (SELECT application_id FROM app_founders WHERE email = ?))").bind(again, e, e).first())(await founderEmail(request, env)) : null;
  if (prev) { vars.prior = priorSummary(prev); vars.opener = againOpener(prev); }
  return json({ id, signed_url, token: token || null, vars });
}
// The first time in a month a founder can't start an interview, the admins get one email,
// so they know to raise the budget or add ElevenLabs credit (Pay As You Go).
async function interviewAlert(env, why) {
  const d = new Date();
  if (!(await allow(env, `iv-alert:${d.getUTCFullYear()}-${d.getUTCMonth() + 1}`, 1, 40 * 86400))) return;
  const reason = why === "budget"
    ? `This month's interviews reached the $${Number(env.INTERVIEW_BUDGET_USD || 0)} budget set on the site, so the "Or just talk" option is hidden until next month. To allow more, raise the interview budget in the site's settings (wrangler.jsonc).`
    : "ElevenLabs wouldn't start an interview. The likeliest reason is that your plan's monthly credits ran out. Turning on Pay As You Go in your ElevenLabs account keeps interviews running.";
  const after = "Founders can still apply with the typed form. You'll get this email at most once a month.";
  await emailAdmins(env, "Stag Hunt: founders can't start AI interviews", `${reason}\n\n${after}`,
    mailTitle("Founders can't start AI interviews") + mailPara(escHtml(reason)) + mailNote(after, 0));
}
// The page reports when the connection to ElevenLabs fails after the site said yes (for example, no credits left)
async function interviewFailed(env, ctx, id) {
  const iv = await env.DB.prepare("SELECT 1 FROM interviews WHERE id = ? AND duration_secs IS NULL AND created_at > ?").bind(id, now() - 600).first();
  if (iv) ctx.waitUntil(interviewAlert(env, "elevenlabs"));
  return json({ ok: true });
}
const APPLY_FIELDS = {
  founder_name: [80, "The founder's full name."],
  why_you: [600, "Why the founder is the one to build this: what they've lived, built or know, in their words."],
  ...DRAFT_FIELDS,
  heard_from: [200, "How the founder heard about Stag Hunt."],
  // Startup rounds only; empty for other raises.
  specific_knowledge: [600, "What the founder knows about this problem that most people don't, and where that knowledge came from."],
  team: [400, "The co-founders, how long they've worked together, and whether everyone is full-time."],
  vision: [400, "If everything works, what the company looks like in ten years, as the founder describes it."],
  milestones: [400, "The milestones after the next goal, in order, with dates and what each proves."],
  biggest_risk: [300, "What the founder says is most likely to kill the company."],
  burn: [80, "Monthly burn (spend) today, e.g. $40K a month."],
  raised_so_far: [300, "Money raised to date and from whom."],
  round_buys: [300, "Which milestone this round gets them to, and months of runway. If runway wasn't said but both the raise amount and monthly burn were, give the raise divided by monthly burn in months, followed by '(estimated)'."],
  price_reason: [400, "Why they set this price, and what must be true at the next round to justify a higher one."],
  committed: [300, "Who has committed to this round so far, and how much."],
};
delete APPLY_FIELDS.discount;
const STARTUP_DEPTH = ["specific_knowledge", "team", "vision", "milestones", "biggest_risk", "burn", "raised_so_far", "round_buys", "price_reason", "committed"];
const APPLY_SYSTEM = DRAFT_SYSTEM.replace("between an investor and a startup founder", "between an AI interviewer and someone applying to raise private capital (a startup round, private equity, real estate, private credit, a fund or other)").replace("facts about the startup", "facts about the deal").split("\nFields:")[0] + `
Fields:
${Object.entries(APPLY_FIELDS).map(([k, [, d]]) => `- ${k}: ${d}`).join("\n")}`;

// The answers members filter on. A second, small pass over the interview fills them, each as one of
// the form's fixed values, so the dropdowns on /apply come back filled in. Anything not clearly said stays empty.
const FILTER_FIELDS = {
  sector_pick: [40, "The company's space: the one closest to what the product is, exactly one of: " + Object.values(SECTORS).join("; ") + ". Robots, devices and other physical products are Hardware and robotics, whatever industry they serve."],
  stage: [20, "Exactly one of: idea, pre_seed, seed, series_a, later."],
  region: [20, "Where the company is based, exactly one of: " + Object.keys(REGIONS).join(", ") + ". Only if the founder names the city, state or country the company is in. Where its customers or market are does not count."],
  revenue: [20, "Monthly revenue today, exactly one of: none, under_10k, 10k_100k, over_100k. Use the monthly revenue figure the founder states; never work it out from customers times price."],
  technical: [5, "yes if a founder is technical (writes the code or builds the product), no if not."],
  repeat_founder: [5, "yes if the founder has started a company before, no if not."],
  years_in_field: [3, "How many years the founder has worked in this field, as a whole number."],
  school: [120, "The university the founder went to, only if they named one."],
};
const FILTER_SYSTEM = `You read the transcript of an interview with someone raising private capital, often a startup founder. Fill in each field using only what they clearly said.
Use exactly the allowed values. If something was not clearly said, return an empty string. Never guess.
Fields:
${Object.entries(FILTER_FIELDS).map(([k, [, d]]) => `- ${k}: ${d}`).join("\n")}`;
async function filterAnswers(env, transcript) {
  try {
    // On Sonnet, not Haiku. Haiku guessed a region from the market, banded $39K a month as over $100K and put
    // weeding robots under Climate (one French test interview). Members filter on these answers.
    const f = await extractFields(env, transcript, FILTER_FIELDS, FILTER_SYSTEM, CLAUDE_DRAFT);
    const out = {};
    if (Object.values(SECTORS).includes(f.sector_pick)) out.sector = f.sector_pick;
    if (Object.hasOwn(STAGES, f.stage)) out.stage = f.stage;
    if (Object.hasOwn(REGIONS, f.region)) out.region = f.region;
    if (Object.hasOwn(REVENUE_BANDS, f.revenue)) out.revenue = f.revenue;
    for (const k of ["technical", "repeat_founder"]) if (/^(yes|no)$/i.test(f[k] || "")) out[k] = f[k].toLowerCase();
    if (/^\d{1,2}$/.test(f.years_in_field || "")) out.years_in_field = f.years_in_field;
    if (f.school) out.school = f.school;
    return out;
  } catch { return {}; }
}

async function finishInterview(request, env, id) {
  const b = await readJson(request);
  const cid = String(b.conversation_id || "");
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(cid)) bad("That interview didn't connect.");
  const iv = await env.DB.prepare("SELECT * FROM interviews WHERE id = ?").bind(id).first();
  if (!iv || (iv.conversation_id && iv.conversation_id !== cid)) throw new HttpError(404, "not_found", "That interview isn't here.");
  if (iv.fields) return json({ fields: JSON.parse(iv.fields) });
  if (!iv.conversation_id) {
    const r = await env.DB.prepare("UPDATE interviews SET conversation_id = ? WHERE id = ? AND conversation_id IS NULL").bind(cid, id).run().catch(() => ({ meta: {} }));
    if (!r.meta.changes) throw new HttpError(404, "not_found", "That interview isn't here.");
  }
  const r = await elFetch(env, `/conversations/${cid}`);
  const c = r.ok ? await r.json() : null;
  if (!c || c.agent_id !== env.INTERVIEW_AGENT_ID) throw new HttpError(404, "not_found", "That interview isn't here.");
  if (!["done", "failed"].includes(c.status)) return json({ pending: true }, 202);   // still being processed; the page asks again
  const secs = Number(c.metadata?.call_duration_secs) || 0;
  const cost = Number.isFinite(c.metadata?.cost_fiat) ? c.metadata.cost_fiat : (secs / 60) * INTERVIEW_USD_PER_MIN;
  const transcript = (c.transcript || []).filter((t) => t.message).map((t) => `${t.role === "agent" ? "Interviewer" : "Founder"}: ${t.message.trim()}`).join("\n");
  const said = (c.transcript || []).filter((t) => t.role === "user" && t.message).map((t) => t.message).join(" ");
  if (said.length < 80) {
    await env.DB.prepare("UPDATE interviews SET duration_secs = ?, cost_usd = ? WHERE id = ?").bind(secs, cost, id).run();
    bad("We didn't hear enough to fill in your application. You can try again, or use the form.");
  }
  if (!(await allow(env, `iv-draft:${id}`, 3, 86400))) bad("We couldn't fill in your application from the interview. Please use the form.");
  const fields = withRunway(await extractFields(env, transcript, APPLY_FIELDS, APPLY_SYSTEM));
  Object.assign(fields, await filterAnswers(env, transcript));
  // Applying again, the call is about what's changed, so that answer is drafted too. The rest of the form
  // already holds their last answers; only what they said fills over it (the page skips blanks).
  if (b.again) Object.assign(fields, await extractFields(env, transcript, { what_changed: [800, "What has changed since the founder's last application, in their words: customers, revenue, team, product, the round. Two to four sentences."] },
    "You read a founder's interview and write down only what they said. Never invent anything. If they said nothing about a field, return an empty string.", CLAUDE_QUICK));
  await env.DB.prepare("UPDATE interviews SET transcript = ?, fields = ?, duration_secs = ?, cost_usd = ? WHERE id = ?")
    .bind(transcript.slice(0, REC_LIMIT), JSON.stringify(fields), secs, cost, id).run();
  return json({ fields });
}
// Members listen through the site; the recording itself stays with ElevenLabs.
async function interviewAudio(env, me, appId) {
  const row = await env.DB.prepare("SELECT i.conversation_id, a.claimed_by, a.min_tier, a.firm_user_id, a.firm_consent_at FROM applications a JOIN interviews i ON i.id = a.interview_id WHERE a.id = ?").bind(appId).first();
  if (!row?.conversation_id || !env.ELEVENLABS_API_KEY || (row.claimed_by !== me.id && !sentToMe(me, row) && me.role !== "admin")) throw new HttpError(404, "not_found", "No recording for this application.");
  const r = await elFetch(env, `/conversations/${row.conversation_id}/audio`);
  if (!r.ok) throw new HttpError(404, "not_found", "The recording isn't available.");
  return new Response(r.body, { headers: { "Content-Type": r.headers.get("Content-Type") || "audio/mpeg", "Cache-Control": "private, max-age=3600" } });
}

// INSERT built from an object's keys. Keys always come from this file, never from a request.
function insertRow(env, table, row) {
  const cols = Object.keys(row);
  return env.DB.prepare(`INSERT INTO ${table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`).bind(...cols.map((c) => row[c]));
}
async function readJson(request) {
  let b;
  try { b = await request.json(); } catch { return {}; }
  if (!b || typeof b !== "object") return {};   // a body of null, a number or a string reads as empty, not a crash
  checkText(b);
  return b;
}
// Objectionable words are refused wherever anyone writes (Apple 1.2): slurs, sexual content, threats.
// Long unbroken strings (photos, keys, sign-in data) are skipped, so only words people type are checked.
const BLOCKED_WORDS = new RegExp("\\b(" + [
  "n[i1]gg(?:er|a|az|ers|as)", "f[a@]gg?(?:ot|ots|s)?", "k[i1]kes?", "sp[i1]cs?", "ch[i1]nks?", "wetbacks?", "trann(?:y|ies)", "r[e3]tards?(?:ed)?",
  "f+u+c+k\\w*", "motherf\\w*", "c[u*]nts?", "cocksuck\\w*", "blowjobs?", "porn\\w*", "pussy", "whores?", "sluts?", "dildos?",
  "kys", "kill\\s+your\\s*self", "go\\s+die", "i\\s+will\\s+kill\\s+you",
].join("|") + ")\\b", "i");
function checkText(v) {
  if (typeof v === "string") {
    if ((/\s/.test(v) || v.length <= 40) && BLOCKED_WORDS.test(v)) throw new HttpError(400, "objectionable", "That includes words Stag Hunt doesn't allow. Please reword it.");
  } else if (v && typeof v === "object") for (const x of Object.values(v)) checkText(x);
}
function now() { return Math.floor(Date.now() / 1000); }
function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers } });
}
const escHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Emails: one centered card that matches the site (forest, gold hairlines, serif type)
// The site's own palette (public/ledger.css): ivory paper, forest ink, brass lines.
const M_INK = "#2E4A3A", M_NAVY = "#2E4A3A", M_MUTED = "#5E6158", M_RULE = "#DACFB8", M_GOLD = "#9C7C3C";
const M_PAPER = "#F1EEE6", M_TINT = "#FFFCF5", M_GOLD_LINE = "#B8975A", M_GOLD_INK = "#7A5F2B", M_FAINT = "#8A8778";
const M_SERIF = "'Cormorant Garamond',Georgia,'Times New Roman',serif";
const M_SANS = "Inter,-apple-system,'Helvetica Neue',Arial,sans-serif";
const M_SERIF_TEXT = "'SH Text','Cormorant Garamond',Georgia,serif";
const M_CARD = "#FFFDF8", M_STRIP = "#F6F3EC", M_TEXT = "#33382F";

// The site's mark, as the app icon image: tables of coloured cells lose their fills in some mail clients.
function checkerMark(size = 44) {
  return `<img src="https://staghunts.com/icon-192.png" width="${size}" height="${size}" alt="" style="display:block;width:${size}px;height:${size}px;border:0;border-radius:${Math.round(size / 5)}px">`;
}

// Laid out like the homepage card: paper page, rounded ivory card with a brass edge, a kicker between
// hairlines, a large serif title, and a paper strip along the bottom for the small print.
function emailShell(app, inner, preheader = "", footnote = "") {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light">
<link href="https://staghunts.com/fonts/web.css?v=1" rel="stylesheet">
<style>:root{color-scheme:light only}a{color:${M_INK}}</style></head>
<body bgcolor="${M_PAPER}" style="margin:0;padding:0;background-color:${M_PAPER};font-family:Georgia,'Times New Roman',serif;color:${M_INK}">
${preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${M_PAPER}">${escHtml(preheader)}</div>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${M_PAPER}" style="background-color:${M_PAPER}"><tr><td align="center" style="padding:40px 14px 32px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${M_CARD}" style="max-width:480px;background-color:${M_CARD};border:1px solid ${M_GOLD};border-radius:16px;border-collapse:separate">
<tr><td align="center" style="padding:36px 30px 8px">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr><td align="center">${checkerMark()}</td></tr></table>
</td></tr>
<tr><td align="center" style="padding:22px 30px 34px;text-align:center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${inner}</table></td></tr>
${footnote ? `<tr><td align="center" bgcolor="${M_STRIP}" style="background-color:${M_STRIP};border-top:1px solid ${M_RULE};border-radius:0 0 16px 16px;padding:18px 30px;font:italic 15px/1.55 ${M_SERIF_TEXT};color:${M_MUTED};text-align:center">${footnote}</td></tr>` : ""}
</table>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding-top:20px;font:italic 15px/1.5 ${M_SERIF};color:${M_MUTED}"><a href="https://staghunts.com" style="color:${M_GOLD_INK};text-decoration:none">staghunts.com</a></td></tr></table>
</td></tr></table></body></html>`;
}

// Building blocks. Every line is centered.
// Small capitals between two brass hairlines, like "For investors" on the homepage
const mailKicker = (t) => `<tr><td align="center" style="padding:0 0 12px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td width="36" style="width:36px;border-top:1px solid ${M_GOLD_LINE};font-size:0;line-height:0">&nbsp;</td>
<td style="padding:0 12px;font:600 12px/1 ${M_SANS};letter-spacing:.22em;text-transform:uppercase;color:${M_GOLD_INK};white-space:nowrap">${t}</td>
<td width="36" style="width:36px;border-top:1px solid ${M_GOLD_LINE};font-size:0;line-height:0">&nbsp;</td></tr></table></td></tr>`;
const mailTitle = (t) => `<tr><td align="center" style="padding:0 0 22px;font:500 38px/1.1 ${M_SERIF};color:${M_INK}">${t}</td></tr>`;
const mailPara = (t, pad = 14) => `<tr><td align="center" style="padding:0 0 ${pad}px;font:18px/1.55 ${M_SERIF_TEXT};color:${M_TEXT}">${t}</td></tr>`;
const mailNote = (t, pad = 14) => `<tr><td align="center" style="padding:0 0 ${pad}px;font:italic 16px/1.55 ${M_SERIF_TEXT};color:${M_MUTED}">${t}</td></tr>`;
// A code as six rounded tiles with a brass edge, as on the site's code boxes
const mailCode = (t) => `<tr><td align="center" style="padding:4px 0 6px"><table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate"><tr>${String(t).split("").map((d) =>
  `<td align="center" valign="middle" width="44" height="58" bgcolor="${M_TINT}" style="width:44px;height:58px;border:1px solid ${M_GOLD_LINE};border-radius:10px;background-color:${M_TINT};font:600 27px/58px ${M_SANS};color:${M_INK};font-variant-numeric:lining-nums tabular-nums">${d}</td>`).join(`<td width="7" style="width:7px;font-size:0;line-height:0">&nbsp;</td>`)}</tr></table></td></tr>`;
// The site's buttons: italic serif with a brass underline and a brass arrow
const openBtn = (href, label) => `<a href="${href}" style="display:inline-block;color:${M_INK};text-decoration:none;font:italic 500 25px/1.1 ${M_SERIF};border-bottom:1.5px solid ${M_GOLD};padding:6px 4px 7px">${escHtml(label)}&nbsp;<span style="color:${M_GOLD};font-style:normal">&rarr;</span></a>`;
const mailBtn = (href, label) => `<tr><td align="center" style="padding:2px 0 6px">${openBtn(href, label)}</td></tr>`;
const mailOr = (t = "or type this code") => `<tr><td align="center" style="padding:24px 0 12px;font:italic 16px/1 ${M_SERIF};color:${M_MUTED}">${t}</td></tr>`;

function codeEmailHtml(app, code, link) {
  return emailShell(app,
    mailKicker("Sign in") +
    mailTitle(escHtml(app)) +
    mailBtn(link, "Enter the hunt") +
    mailOr() +
    mailCode(code),
    `Your code is ${code}. It works once, for 10 minutes.`,
    "The link and code work once, for 10 minutes. Didn't ask for this? You can ignore this email.");
}
function backupHtml(app, date) {
  const month = new Date(date + "T12:00:00Z").toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  return mailLayout(app,
    mailKicker(escHtml(month)) +
    mailTitle("Monthly backup") +
    mailPara("Every deal in your hunts, with its calls and investments, is in the spreadsheet attached. It opens in Excel or Google Sheets.") +
    mailPara("Keep it somewhere safe. It holds members' deals and terms.", 0),
    " Sent to admins on the first of each month.", false);
}

// Passkeys (Face ID / Touch ID)

function deviceName(request) {
  const ua = request.headers.get("User-Agent") || "";
  if (/iPhone/.test(ua)) return "iPhone"; if (/iPad/.test(ua)) return "iPad"; if (/Android/.test(ua)) return "Android";
  if (/Macintosh/.test(ua)) return "Mac"; if (/Windows/.test(ua)) return "Windows"; return "This device";
}

async function saveChallenge(env, kind, challenge, userId = null) {
  const id = crypto.randomUUID();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM webauthn_challenges WHERE expires_at < ?").bind(now()),
    env.DB.prepare("INSERT INTO webauthn_challenges (id, user_id, kind, challenge, expires_at) VALUES (?, ?, ?, ?, ?)").bind(id, userId, kind, challenge, now() + 300),
  ]);
  return id;
}
async function takeChallenge(env, id, kind) {
  const row = await env.DB.prepare("SELECT * FROM webauthn_challenges WHERE id = ? AND kind = ?").bind(String(id || ""), kind).first();
  if (row) await env.DB.prepare("DELETE FROM webauthn_challenges WHERE id = ?").bind(row.id).run();   // single use
  return row && row.expires_at >= now() ? row : null;
}

async function listPasskeys(env, me) {
  const { results } = await env.DB.prepare("SELECT id, name, created_at, last_used FROM passkeys WHERE user_id = ? ORDER BY created_at").bind(me.id).all();
  return json({ passkeys: results });
}

async function passkeyRegisterOptions(env, me) {
  const existing = (await env.DB.prepare("SELECT id, transports FROM passkeys WHERE user_id = ?").bind(me.id).all()).results;
  const options = await generateRegistrationOptions({
    rpName: "Stag Hunt", rpID: RP_ID,
    userName: me.email, userDisplayName: me.name || me.email,
    userID: new TextEncoder().encode(me.id),
    attestationType: "none",
    excludeCredentials: existing.map((c) => ({ id: c.id, transports: c.transports ? JSON.parse(c.transports) : undefined })),
    authenticatorSelection: { residentKey: "required", userVerification: "required" },
  });
  const challengeId = await saveChallenge(env, "register", options.challenge, me.id);
  return json({ options, challengeId });
}

async function passkeyRegisterVerify(request, env, me) {
  const b = await readJson(request);
  const ch = await takeChallenge(env, b.challengeId, "register");
  if (!ch || ch.user_id !== me.id) bad("That took too long. Please try again.");
  let v;
  try {
    v = await verifyRegistrationResponse({ response: b.response, expectedChallenge: ch.challenge, expectedOrigin: RP_ORIGIN, expectedRPID: RP_ID, requireUserVerification: true });
  } catch (e) { console.error("passkey register", e && e.message); bad("Couldn't set that up. Please try again."); }
  if (!v.verified) bad("Couldn't set that up. Please try again.");
  const c = v.registrationInfo.credential;
  await env.DB.prepare("INSERT OR REPLACE INTO passkeys (id, user_id, public_key, counter, transports, name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(c.id, me.id, isoBase64URL.fromBuffer(c.publicKey), c.counter || 0, JSON.stringify(c.transports || []), clean(b.name, 60) || deviceName(request), now()).run();
  return json({ ok: true });
}

async function deletePasskey(env, me, id) {
  await env.DB.prepare("DELETE FROM passkeys WHERE id = ? AND user_id = ?").bind(id, me.id).run();
  return json({ ok: true });
}

async function passkeyLoginOptions(env) {
  const options = await generateAuthenticationOptions({ rpID: RP_ID, userVerification: "required" });
  const challengeId = await saveChallenge(env, "login", options.challenge);
  return json({ options, challengeId });
}

async function passkeyLoginVerify(request, env) {
  const b = await readJson(request);
  const ch = await takeChallenge(env, b.challengeId, "login");
  if (!ch) return json({ error: "expired", message: "That took too long. Please try again." }, 400);
  const credId = String(b.response && b.response.id || "");
  const pk = await env.DB.prepare("SELECT * FROM passkeys WHERE id = ?").bind(credId).first();
  if (!pk) return json({ error: "unknown_passkey", message: "That Face ID or Touch ID was removed from your account. Sign in with email, then set it up again in your profile." }, 400);
  let v;
  try {
    v = await verifyAuthenticationResponse({
      response: b.response, expectedChallenge: ch.challenge, expectedOrigin: RP_ORIGIN, expectedRPID: RP_ID, requireUserVerification: true,
      credential: { id: pk.id, publicKey: isoBase64URL.toBuffer(pk.public_key), counter: pk.counter, transports: pk.transports ? JSON.parse(pk.transports) : undefined },
    });
  } catch (e) { console.error("passkey login", e && e.message); return json({ error: "failed", message: "Couldn't verify that. Please try again." }, 400); }
  if (!v.verified) return json({ error: "failed", message: "Couldn't verify that. Please try again." }, 400);
  const user = await env.DB.prepare("SELECT * FROM users WHERE id = ? AND status = 'active'").bind(pk.user_id).first();
  if (!user) return json({ error: "failed", message: "Couldn't verify that. Please try again." }, 400);
  const t = now(), s = await newSession(env, user.id, t);
  await env.DB.batch([
    env.DB.prepare("UPDATE passkeys SET counter = ?, last_used = ? WHERE id = ?").bind(v.authenticationInfo.newCounter || 0, t, pk.id),
    env.DB.prepare("UPDATE users SET last_login = ? WHERE id = ?").bind(t, user.id),
    s.insert,
  ]);
  return json({ ok: true }, 200, { "Set-Cookie": s.cookie });
}

// Notifications

async function updateNotifications(request, env, me) {
  const b = await readJson(request);
  await env.DB.prepare("UPDATE users SET notify_deals = ?, notify_digest = ? WHERE id = ?")
    .bind(b.notify_deals ? 1 : 0, b.notify_digest ? 1 : 0, me.id).run();
  return json({ ok: true });
}

function mailLayout(app, inner, footer = "", optOut = true) {
  return emailShell(app, inner + `<tr><td style="padding-top:28px"><div style="border-top:1px solid ${M_RULE};font-size:0;line-height:0">&nbsp;</div></td></tr>
<tr><td align="center" style="padding-top:18px;font:italic 13px/1.6 Georgia,serif;color:${M_MUTED}">Deals and terms shared in Stag Hunt stay among members.${footer}${optOut ? " You can turn these emails off in your profile." : ""}</td></tr>`);
}

const firstName = (u) => String(u.name || "").trim().split(/\s+/)[0] || "";

// Sign-in emails go through Resend when RESEND_API_KEY is set: a sender with a long track record lands in
// the inbox more often than a young domain on its own. Cloudflare's sender stays as the fallback.
async function sendLoginMail(env, { to, subject, text, html }) {
  if (env.RESEND_API_KEY) {
    try {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: `${env.APP_NAME} <${env.MAIL_FROM}>`, to: [to], subject, text, html }),
      });
      if (r.ok) return;
      console.error("resend failed", r.status, await r.text());
    } catch (e) { console.error("resend failed", e && e.message); }
  }
  await env.EMAIL.send({ to, from: { email: env.MAIL_FROM, name: env.APP_NAME }, subject, text, html });
}

// Mail to people outside Stag Hunt (founders) also goes through Resend first, for the same reason as sign-in mail.
async function sendMail(env, to, subject, text, html, extra = {}) {
  const { fromEmail, fromName, resend, ...rest } = extra;
  if (resend && env.RESEND_API_KEY) {
    try {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: `${fromName || env.APP_NAME} <${fromEmail || env.MAIL_FROM}>`, to: [to], subject, text, html,
          ...(rest.replyTo ? { reply_to: rest.replyTo } : {}) }),
      });
      if (r.ok) return true;
      console.error("resend failed", r.status, await r.text());
    } catch (e) { console.error("resend failed", e && e.message); }
  }
  try { await env.EMAIL.send({ to, from: { email: fromEmail || env.MAIL_FROM, name: fromName || env.APP_NAME }, subject, text, html, ...rest }); return true; }
  catch (e) { console.error("mail failed", to, e && e.message); return false; }
}

// A short heads-up to members when someone shares a new deal
async function emailNewDeal(env, d) {
  // Only the deal's hunt, at this check size, cleared, and not anyone who blocked the bringer
  const { results } = await env.DB.prepare(`SELECT email, name FROM users WHERE status = 'active' AND notify_deals = 1 AND id != ?
    AND (tier IS NULL OR ? IS NULL OR tier >= ?) AND ${clearedSql()}
    AND id IN (SELECT person FROM memberships WHERE hunt = ?)
    AND id NOT IN (SELECT user_id FROM blocks WHERE blocked_id = ?)`).bind(d.poster_id, d.min_tier, d.min_tier, d.home_hunt, d.poster_id).all();
  for (const u of results) await sendMail(env, u.email, ...newDealMail(env, d, u));
}

function newDealMail(env, d, u) {
  const link = dealLink(d.id), first = firstName(u);
  return [`New deal: ${d.company}`,
      `${first ? `${first}, ` : ""}${d.poster} shared a new deal in Stag Hunt.\n\n${d.company}: ${d.one_liner}\nHow they're raising: ${d.round_type}\n\nWould you invest? Say yes or no: ${link}`,
      mailLayout(env.APP_NAME,
        mailKicker(`${first ? `${escHtml(first)}, ` : ""}${escHtml(d.poster)} shared a new deal`) + mailTitle(escHtml(d.company)) +
        mailPara(escHtml(d.one_liner), 6) + mailNote(escHtml(d.round_type)) +
        mailBtn(link, "Yes or no?"))];
}

// Monday digest: what's new, what's waiting for your yes or no, and who brought deals this month
async function sendWeeklyDigest(env) {
  const t = now(), weekAgo = t - 7 * 86400;
  const monthStart = Math.floor(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1) / 1000);
  const inbound = (await env.DB.prepare("SELECT COUNT(*) AS n FROM applications WHERE status = 'open' AND firm_user_id IS NULL AND created_at > ?").bind(weekAgo).first()).n;
  const [newDeals, members, contributors] = await Promise.all([
    env.DB.prepare(`SELECT d.id, d.company, d.one_liner, d.min_tier, d.poster_id, d.home_hunt, COALESCE(u.name,u.email) AS poster
      FROM deals d JOIN users u ON u.id = d.poster_id WHERE d.created_at > ? ORDER BY d.created_at DESC`).bind(weekAgo).all(),
    env.DB.prepare("SELECT id, email, name, role, tier, created_at, accredited, statement_at FROM users WHERE status = 'active' AND notify_digest = 1").all(),
    env.DB.prepare(`SELECT COALESCE(u.name,u.email) AS name, COUNT(*) AS n FROM deals d JOIN users u ON u.id = d.poster_id
      WHERE d.created_at >= ? GROUP BY d.poster_id ORDER BY n DESC`).bind(monthStart).all(),
  ]);
  for (const m of members.results) {
    await withHunts(env, m);   // the same rule as the app: only deals in their hunts
    const mail = await digestMail(env, m, newDeals.results, contributors.results, inbound);
    if (mail) await sendMail(env, m.email, ...mail);
  }
}

// One member's Monday digest, or null when there is nothing worth an email (unless forced, for a test)
async function digestMail(env, m, newDeals, contributors, inbound, force = false, sample = null) {
  const blocked = sample ? new Set() : await blockedIds(env, m);   // the same rule as the app: nothing from members they blocked
  const mine = sample ? sample.mine : newDeals.filter((d) => fits(m, d) && !blocked.has(d.poster_id));   // only deals at their check size
  const { toScore, ours, yourCalls, record, checks } = sample || await digestFacts(env, m);
  if (!mine.length && !toScore.length && !inbound && !ours.length && !force) return null;   // nothing worth an email
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const portfolio = portfolioLines(checks);
  const week = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/New_York" });
  const quiet = !mine.length && !toScore.length && !inbound && !ours.length;
  const fp = await env.DB.prepare("SELECT day, hash FROM ledger_heads ORDER BY day DESC LIMIT 1").first().catch(() => null);
  const fpLine = fp ? `Record fingerprint for ${fp.day}: ${fp.hash}. Keep this email: it proves no call made before that day can be changed later.` : "";
  const first = firstName(m), hi = first ? `${first}, ` : "";
  const madeCalls = yourCalls.n ? `You made ${plural(yourCalls.n, "call")} this past week.` : "";
  // Your record in one line, so it never drifts out of mind
  const recordLine = record.n ? `Your record: ${plural(record.n, "call")}${record.known ? `, ${record.known} with an outcome, ${record.right} right` : ", none with an outcome yet"}.` : "";
  const quietLine = `A quiet week${first ? `, ${first}` : ""}. No new deals, and nothing is waiting for your yes or no.`;
  // One labeled block per topic, divided by a thin rule
  const section = (label, inner) => `<tr><td align="center" style="padding:18px 0 6px;border-top:1px solid ${M_RULE};font:600 12px/1.4 ${M_SANS};letter-spacing:.14em;text-transform:uppercase;color:${M_MUTED}">${label}</td></tr>` + inner;
  const link = (href, t) => `<a href="${href}" style="color:${M_NAVY}">${t}</a>`;
  const dealRows = mine.map((d) => mailPara(`${link(dealLink(d.id), `<b>${escHtml(d.company)}</b>`)}<br><span style="font-size:14px;color:${M_MUTED}">${escHtml(d.one_liner)}<br>Brought by ${d.poster_id === m.id ? "you" : escHtml(d.poster)}</span>`, 10)).join("");
  const hunters = contributors.length ? contributors.map((c) => `${escHtml(c.name)} (${c.n})`).join(", ") : "No one has brought a deal yet this month.";
  const subject = hi + (mine.length ? `${plural(mine.length, "new deal")} this week`
    : ours.length ? `members made calls on your deal${ours.length === 1 ? "" : "s"} this week`
    : toScore.length ? `${plural(toScore.length, "deal")} waiting for your yes or no`
    : inbound ? `${plural(inbound, "founder")} applied this week`
    : "a quiet week in Stag Hunt");
  const subjectCased = subject.charAt(0).toUpperCase() + subject.slice(1);
  const text = [`${first ? `${first}, here is your week` : "Your week in Stag Hunt"} (week of ${week})`,
    sample ? "Sample numbers, so you can see what a full week looks like." : "",
    quiet ? quietLine : "", madeCalls,
    ours.length ? `Your deals:\n${ours.map((d) => `- ${d.company}: ${plural(d.n, "new call")} from members`).join("\n")}` : "",
    mine.length ? `New this week:\n${mine.map((d) => `- ${d.company}: ${d.one_liner} (brought by ${d.poster_id === m.id ? "you" : d.poster})`).join("\n")}` : "",
    toScore.length ? `Waiting for your yes or no: ${toScore.map((d) => d.company).join(", ")}` : "",
    inbound ? `Founders who applied: ${inbound} new (https://staghunts.com/app#/inbound)` : "",
    recordLine ? `${recordLine} https://staghunts.com/app#/history` : "",
    portfolio ? `Your portfolio: ${portfolio.headline}\n${portfolio.lines.join("\n")}` : "",
    `Deals brought this month: ${contributors.map((c) => `${c.name} (${c.n})`).join(", ") || "none yet"}`,
    fpLine, "https://staghunts.com/app"].filter(Boolean).join("\n\n");
  return [subjectCased, text,
    mailLayout(env.APP_NAME,
      mailTitle(first ? `${escHtml(first)}, here is your week` : "Your week in Stag Hunt") + mailKicker(`Week of ${week}`) +
      (sample ? mailNote("Sample numbers, so you can see what a full week looks like.") : "") +
      (quiet ? mailPara(escHtml(quietLine)) : "") + (madeCalls ? mailNote(madeCalls) : "") +
      (ours.length ? section("Your deals", ours.map((d) => mailPara(`${link(dealLink(d.id), `<b>${escHtml(d.company)}</b>`)}<br><span style="font-size:14px;color:${M_MUTED}">${plural(d.n, "new call")} from members</span>`, 10)).join("")) : "") +
      (mine.length ? section(`New this week (${mine.length})`, dealRows) : "") +
      (toScore.length ? section("Waiting for your yes or no", mailPara(toScore.map((d) => link(dealLink(d.id), escHtml(d.company))).join(", "))) : "") +
      (inbound ? section("Founders who applied", mailPara(`${link("https://staghunts.com/app#/inbound", plural(inbound, "new application"))}. Take a call if one fits what you invest in.`)) : "") +
      section("Deals brought this month", mailNote(hunters)) +
      (portfolio ? section("Your portfolio", mailPara(`<b>${escHtml(portfolio.headline)}</b>`, 6) + portfolio.lines.map((l) => mailNote(escHtml(l), 4)).join("")) : "") +
      (recordLine ? section("Your record", mailNote(`${escHtml(recordLine)} <a href="https://staghunts.com/app#/history" style="color:${M_NAVY}">See it</a>`)) : "") +
      mailBtn("https://staghunts.com/app", "Open Stag Hunt") +
      (fp ? mailNote(`Record fingerprint for ${fp.day}: <span style="font-family:Menlo,monospace;word-break:break-all">${fp.hash}</span>. Keep this email: it proves no call made before that day can be changed later.`) : ""))];
}

// Your record: every deal you brought, called or backed, for your eyes only
async function myHistory(env, me, format = "json") {
  const { results } = await env.DB.prepare(`SELECT d.id, d.company, d.sector, d.status, d.outcome, d.created_at,
      d.poster_id = ?1 AS brought, s.yes AS my_yes, s.why AS my_why, s.updated_at AS called_at,
      (SELECT COUNT(*) FROM scores x WHERE x.deal_id = d.id AND x.member_id != ?1) AS calls,
      (SELECT COALESCE(SUM(x.yes),0) FROM scores x WHERE x.deal_id = d.id AND x.member_id != ?1) AS yeses,
      i.amount_cents, i.realized_cents, COALESCE(i.paper_cents, i.amount_cents) AS paper_cents, i.invested_on
    FROM deals d
    LEFT JOIN scores s ON s.deal_id = d.id AND s.member_id = ?1
    LEFT JOIN investments i ON i.deal_id = d.id AND i.member_id = ?1
    WHERE d.poster_id = ?1 OR s.member_id IS NOT NULL OR i.member_id IS NOT NULL
    ORDER BY d.created_at DESC`).bind(me.id).all();
  // Judge alone: others' yeses stay hidden on open deals until you make your own call
  const deals = results.map((d) => me.role !== "observer" && SCORING.includes(d.status) && d.my_yes === null ? { ...d, yeses: null } : d);
  // The group's averages, for comparison. Open deals you haven't called stay out, so nothing leaks before your own call.
  const seen = `(d.status NOT IN ('reviewing','founder_call') OR EXISTS (SELECT 1 FROM scores c WHERE c.deal_id = d.id AND c.member_id = ?1))`;
  const [calls, sourced, backing] = await Promise.all([
    env.DB.prepare(`SELECT COUNT(*) AS n, AVG(s.yes) AS yes_rate, AVG((s.updated_at - d.created_at) / 86400.0) AS days,
        SUM(d.outcome IS NOT NULL) AS known, AVG(CASE WHEN d.outcome IS NOT NULL THEN s.yes = (d.outcome IN ${GOOD_SQL}) END) AS good_rate
      FROM scores s JOIN deals d ON d.id = s.deal_id WHERE s.member_id != d.poster_id AND s.member_id != ?1 AND ${seen}`).bind(me.id).first(),
    env.DB.prepare(`SELECT AVG(y) AS member_yes, (SELECT AVG(outcome IN ${GOOD_SQL}) FROM deals WHERE outcome IS NOT NULL AND poster_id != ?1) AS went_well
      FROM (SELECT AVG(s.yes) AS y FROM deals d JOIN scores s ON s.deal_id = d.id AND s.member_id != d.poster_id
        WHERE d.poster_id != ?1 AND ${seen} GROUP BY d.id)`).bind(me.id).first(),
    env.DB.prepare(`SELECT SUM(amount_cents) AS invested, SUM(COALESCE(realized_cents,0) + COALESCE(paper_cents, amount_cents)) AS worth
      FROM investments WHERE member_id != ?1`).bind(me.id).first(),
  ]);
  if (format === "csv") return historyCsv(deals);
  // The App Review demo gets no real numbers, and the group's money figure is for cleared accounts (I16).
  const group = me.demo ? { n: 0, yes_rate: null, days: null, known: 0, good_rate: null, member_yes: null, went_well: null, multiple: null }
    : { ...calls, ...sourced, multiple: cleared(me) && backing.invested ? backing.worth / backing.invested : null };
  return json({ joined: me.created_at, deals, group });
}

// Personal key: shown once, stored only as a hash, and a new one replaces the old
async function makeApiKey(env, me) {
  if (!(await allow(env, `api-key:${me.id}`, 10, 86400))) throw new HttpError(429, "rate_limited", "You've made several keys today. Try again tomorrow.");
  const key = "shk_" + randomToken();
  await env.DB.prepare(`INSERT INTO api_keys (user_id, key_hash, last4, created_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET key_hash = excluded.key_hash, last4 = excluded.last4, created_at = excluded.created_at, last_used_at = NULL`)
    .bind(me.id, await sha256(key), key.slice(-4), now()).run();
  const first = firstName(me);
  await sendMail(env, me.email, "A key was made for your Stag Hunt record",
    `${first ? first + ", a" : "A"} read-only key ending in ${key.slice(-4)} was just made for your record in Stag Hunt. If this wasn't you, turn it off on Your record: https://staghunts.com/app#/history`,
    mailLayout(env.APP_NAME, mailKicker("Your record") + mailTitle("A new key was made") +
      mailPara(`${first ? escHtml(first) + ", a" : "A"} read-only key ending in <b>${escHtml(key.slice(-4))}</b> was just made for your record. It can read your record and nothing else.`) +
      mailNote("If this wasn't you, turn it off. Any older key has already stopped working.") +
      mailBtn("https://staghunts.com/app#/history", "Open Your record"), "", false));
  return json({ key });
}
async function keyUser(env, key) {
  const u = /^shk_[A-Za-z0-9_-]{43}$/.test(key) && await env.DB.prepare(
    "SELECT u.* FROM api_keys k JOIN users u ON u.id = k.user_id WHERE k.key_hash = ? AND u.status = 'active'").bind(await sha256(key)).first();
  if (!u) throw new HttpError(401, "bad_key", "That key doesn't work. Make a new one on Your record in Stag Hunt.");
  await env.DB.prepare("UPDATE api_keys SET last_used_at = ? WHERE user_id = ?").bind(now(), u.id).run();
  return u;
}

// The same record as a spreadsheet: opens in Excel, Numbers or Google Sheets
function historyCsv(deals) {
  const day = (s) => (s ? new Date(s * 1000).toISOString().slice(0, 10) : "");
  const dollars = (c) => (c == null ? "" : Math.round(c / 100));
  const good = (o) => GOOD.includes(o);
  const head = ["Deal shared", "Company", "Sector", "Your part", "Your call", "Called on", "Days to call", "Other members' calls", "Their yeses",
    "Your check ($)", "Invested on", "Cash back ($)", "Worth today ($)", "Multiple", "Status", "Outcome", "Your call was right", "Your why", "Link"];
  const rows = deals.map((d) => {
    const back = d.amount_cents ? (d.realized_cents || 0) + (d.paper_cents || 0) : null;
    return [day(d.created_at), d.company, d.sector, d.brought ? "Brought it" : d.my_yes === null ? "Backed it" : "Called it",
      d.my_yes === null ? "" : d.my_yes ? "Yes" : "No", day(d.called_at),
      d.called_at && !d.brought ? Math.max(0, (d.called_at - d.created_at) / 86400).toFixed(1) : "",
      d.calls, d.yeses ?? "hidden until you call", dollars(d.amount_cents), d.invested_on || "", dollars(d.realized_cents), dollars(back),
      back != null ? (back / d.amount_cents).toFixed(2) : "", d.status, d.outcome || "",
      d.outcome && d.my_yes !== null && !d.brought ? (!!d.my_yes === good(d.outcome) ? "Yes" : "No") : "", d.my_why || "", dealLink(d.id)];
  });
  const csv = "\ufeff" + [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="stag-hunt-my-record-${day(now())}.csv"`, "Cache-Control": "no-store" } });
}

async function digestFacts(env, m) {
  const weekAgo = now() - 7 * 86400;
  const [toScore, yourDeals, yourCalls, record, checks] = await Promise.all([
    env.DB.prepare(`SELECT d.id, d.company FROM deals d WHERE d.status IN ('reviewing','founder_call') AND d.poster_id != ?1
      AND d.poster_id NOT IN (SELECT blocked_id FROM blocks WHERE user_id = ?1)
      AND ${fitsSql(m)} AND NOT EXISTS (SELECT 1 FROM scores s WHERE s.deal_id = d.id AND s.member_id = ?1) ORDER BY d.created_at DESC LIMIT 10`).bind(m.id).all(),
    env.DB.prepare(`SELECT d.id, d.company, COUNT(*) AS n FROM deals d JOIN scores s ON s.deal_id = d.id
      WHERE d.poster_id = ? AND s.member_id != d.poster_id AND s.updated_at > ? GROUP BY d.id ORDER BY n DESC`).bind(m.id, weekAgo).all(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM scores WHERE member_id = ? AND updated_at > ?").bind(m.id, weekAgo).first(),
    env.DB.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(d.outcome IS NOT NULL),0) AS known,
        COALESCE(SUM(d.outcome IS NOT NULL AND s.yes = (d.outcome IN ${GOOD_SQL})),0) AS right
      FROM scores s JOIN deals d ON d.id = s.deal_id WHERE s.member_id = ? AND d.poster_id != ?`).bind(m.id, m.id).first(),
    env.DB.prepare(`SELECT d.company, i.amount_cents AS amount, COALESCE(i.realized_cents,0) AS back, COALESCE(i.paper_cents, i.amount_cents) AS paper
      FROM investments i JOIN deals d ON d.id = i.deal_id WHERE i.member_id = ? AND i.amount_cents > 0`).bind(m.id).all(),
  ]);
  return { toScore: toScore.results, ours: yourDeals.results, yourCalls, record, checks: checks.results };
}

// Your checks as numbers: total, value, multiple, spread of check sizes, concentration, best and weakest
function portfolioLines(checks) {
  if (!checks || !checks.length) return null;
  const $ = (c) => "$" + Math.round(c / 100).toLocaleString("en-US");
  const x = (c) => (c.back + c.paper) / c.amount;
  const put = checks.reduce((t, c) => t + c.amount, 0), worth = checks.reduce((t, c) => t + c.back + c.paper, 0), back = checks.reduce((t, c) => t + c.back, 0);
  const sizes = checks.map((c) => c.amount).sort((a, b) => a - b), mid = sizes[Math.floor((sizes.length - 1) / 2)];
  const byX = [...checks].sort((a, b) => x(b) - x(a)), top = sizes[sizes.length - 1];
  const lines = [
    `Cash back so far: ${$(back)}. Still invested, at today's value: ${$(worth - back)}.`,
    checks.length > 1 ? `Check sizes: smallest ${$(sizes[0])}, middle ${$(mid)}, largest ${$(top)}.` : "",
    checks.length > 1 ? `Your largest check is ${Math.round((top / put) * 100)}% of everything you have put in.` : "",
    checks.length > 1 ? `Best: ${byX[0].company} at ${x(byX[0]).toFixed(1)}x. Weakest: ${byX[byX.length - 1].company} at ${x(byX[byX.length - 1]).toFixed(1)}x.` : "",
  ].filter(Boolean);
  return { headline: `${$(put)} in ${checks.length} check${checks.length === 1 ? "" : "s"}, worth ${$(worth)} today (${(worth / put).toFixed(2)}x).`, lines };
}

// What a busy week looks like, for the sample test email. Every name here is made up.
const SAMPLE_WEEK = {
  mine: [
    { id: "sample", company: "Tidewater Grid", one_liner: "Software that balances the power grid for small utilities.", poster: "A member", poster_id: "" },
    { id: "sample", company: "Quarry Labs", one_liner: "Recycled concrete that is stronger than new.", poster: "Another member", poster_id: "" },
  ],
  toScore: [{ id: "sample", company: "Tidewater Grid" }, { id: "sample", company: "Quarry Labs" }],
  ours: [{ id: "sample", company: "Ledgerline", n: 4 }],
  yourCalls: { n: 3 },
  record: { n: 18, known: 7, right: 5 },
  checks: [
    { company: "Northwind Robotics", amount: 500000, back: 0, paper: 1500000 },
    { company: "Ledgerline", amount: 1000000, back: 2500000, paper: 0 },
    { company: "Ember Health", amount: 1500000, back: 0, paper: 0 },
    { company: "Tidewater Grid", amount: 10000000, back: 0, paper: 18000000 },
    { company: "Harbor Bio", amount: 50000000, back: 0, paper: 50000000 },
  ],
};

// "Send me a test": both automated emails, to the signed-in person only
async function sendTestEmails(env, me, sample = false) {
  if (!(await allow(env, `test-mail:${me.id}`, 10, 86400))) throw new HttpError(429, "rate_limited", "That's enough test emails for today. Try again tomorrow.");
  const t = now(), weekAgo = t - 7 * 86400;
  const monthStart = Math.floor(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1) / 1000);
  const [latest, newDeals, contributors, inbound] = await Promise.all([
    env.DB.prepare(`SELECT d.id, d.company, d.one_liner, d.round_type, COALESCE(u.name,u.email) AS poster
      FROM deals d JOIN users u ON u.id = d.poster_id WHERE ${fitsSql(me)} ORDER BY d.created_at DESC LIMIT 1`).first(),
    env.DB.prepare(`SELECT d.id, d.company, d.one_liner, d.min_tier, d.poster_id, d.home_hunt, COALESCE(u.name,u.email) AS poster
      FROM deals d JOIN users u ON u.id = d.poster_id WHERE d.created_at > ? ORDER BY d.created_at DESC`).bind(weekAgo).all(),
    env.DB.prepare(`SELECT COALESCE(u.name,u.email) AS name, COUNT(*) AS n FROM deals d JOIN users u ON u.id = d.poster_id
      WHERE d.created_at >= ? GROUP BY d.poster_id ORDER BY n DESC`).bind(monthStart).all(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM applications WHERE status = 'open' AND firm_user_id IS NULL AND created_at > ?").bind(weekAgo).first(),
  ]);
  const test = ([subject, text, html]) => [`${sample ? "Sample" : "Test"}: ${subject}`, text, html];
  if (sample) {
    if (!await sendMail(env, me.email, ...test(await digestMail(env, me, [], [{ name: "A member", n: 2 }, { name: "Another member", n: 1 }], 2, true, SAMPLE_WEEK))))
      throw new HttpError(502, "mail_failed", "The sample email didn't send. Try again in a minute.");
    return json({ ok: true, to: me.email });
  }
  const deal = latest || { id: "example", company: "Example Co", one_liner: "What a new deal email looks like.", round_type: "Seed", poster: me.name || me.email };
  const a = await sendMail(env, me.email, ...test(newDealMail(env, deal, me)));
  const b = await sendMail(env, me.email, ...test(await digestMail(env, me, newDeals.results, contributors.results, inbound.n, true)));
  if (!a || !b) throw new HttpError(502, "mail_failed", "The test email didn't send. Try again in a minute.");
  return json({ ok: true, to: me.email });
}

// 1st of each month: email each admin a copy of the deals sheet. An admin sees only the deals any member in their place would,
// so each copy holds that admin's hunts. The whole record is still safe: the ledger
// proves every call, and Cloudflare keeps its own copies of the database.
async function sendMonthlyBackup(env) {
  const date = new Date().toISOString().slice(0, 10);
  const admins = (await env.DB.prepare("SELECT * FROM users WHERE status = 'active' AND role = 'admin'").all()).results;
  for (const a of admins) {
    const csv = await (await exportCsv(env, await withHunts(env, a))).text();
    await sendMail(env, a.email, `Stag Hunt monthly backup (${date})`,
      "Every deal in your hunts, with its calls and investments, is in the spreadsheet attached. Keep it somewhere safe. It holds members' deals and terms.",
      backupHtml(env.APP_NAME, date),
      { attachments: [{ content: new TextEncoder().encode(csv), filename: `stag-hunt-deals-${date}.csv`, type: "text/csv", disposition: "attachment" }] });
  }
}

// Sign in with Google (members only)

const GOOGLE_REDIRECT = "https://staghunts.com/api/auth/google/callback";
const redirectTo = (loc, headers = {}) => new Response(null, { status: 302, headers: { Location: loc, "Cache-Control": "no-store", ...headers } });
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function googleStart(env) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return redirectTo("/login?google=off");
  const state = randomToken(), verifier = randomToken() + randomToken();
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const q = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID.trim(), redirect_uri: GOOGLE_REDIRECT, response_type: "code",
    scope: "openid email profile", state, code_challenge: challenge, code_challenge_method: "S256", prompt: "select_account",
  });
  return redirectTo("https://accounts.google.com/o/oauth2/v2/auth?" + q, {
    "Set-Cookie": `sh_g=${state}.${verifier}; Path=/api/auth/google; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
  });
}

async function googleCallback(request, env, url) {
  const clear = { "Set-Cookie": "sh_g=; Path=/api/auth/google; HttpOnly; Secure; SameSite=Lax; Max-Age=0" };
  const [state, verifier] = String(getCookie(request, "sh_g") || "").split(".");
  if (!state || !verifier || url.searchParams.get("state") !== state || !url.searchParams.get("code")) return redirectTo("/login?google=failed", clear);
  let tok;
  try {
    const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code: url.searchParams.get("code"), client_id: env.GOOGLE_CLIENT_ID.trim(), client_secret: String(env.GOOGLE_CLIENT_SECRET).trim(),
        redirect_uri: GOOGLE_REDIRECT, grant_type: "authorization_code", code_verifier: verifier }) });
    tok = await r.json();
    if (!r.ok || !tok.id_token) throw new Error(tok.error || "no id_token");
  } catch (e) { console.error("google token", e && e.message); return redirectTo("/login?google=failed", clear); }
  // The ID token came straight from Google's token endpoint over TLS, so its contents can be trusted; still check the basics.
  let claims;
  try { claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(tok.id_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)))); }
  catch { return redirectTo("/login?google=failed", clear); }
  const t = now();
  if (claims.aud !== env.GOOGLE_CLIENT_ID.trim() || !["https://accounts.google.com", "accounts.google.com"].includes(claims.iss) || claims.exp < t || claims.email_verified !== true) {
    return redirectTo("/login?google=failed", clear);
  }
  const email = normalizeEmail(claims.email);
  if (await passkeyOnly(env, email)) return redirectTo("/login?passkey=only", clear);
  const user = email && await signUp(env, email, clean(claims.name, 80));
  if (!user) return redirectTo("/login?google=notmember", clear);
  const s = await newSession(env, user.id, t);
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET last_login = ?, name = COALESCE(name, ?) WHERE id = ?").bind(t, clean(claims.name, 80), user.id),
    s.insert,
  ]);
  const h = new Headers({ Location: "/app", "Cache-Control": "no-store" });
  h.append("Set-Cookie", clear["Set-Cookie"]);
  h.append("Set-Cookie", s.cookie);
  return new Response(null, { status: 302, headers: h });
}


// Reading aloud (public pages only)
// Reading help can read public pages in studio voices from ElevenLabs. It speaks only text that is
// really on that public page, never anything from the members' app, so no deal or call ever leaves the site.
// Each clip is cached at the edge, and fresh clips are limited per visitor and per day.
const VOICES = [
  { key: "jonathan", name: "Jonathan's AI voice", env: "JONATHAN_VOICE_ID" },   // Cloned voice; the id stays a secret. The name says "AI" so listeners know.
  { key: "rachel", name: "Rachel, calm", id: "21m00Tcm4TlvDq8ikWAM" },
  { key: "adam", name: "Adam, deep", id: "pNInz6obpgDQGcFmaJgB" },
  { key: "bella", name: "Bella, soft", id: "EXAVITQu4vr4xnSDxMaL" },
  { key: "antoni", name: "Antoni, warm", id: "ErXwobaYiN019PkySvjV" },
];
const voiceId = (env, v) => v.id || env[v.env] || "";
const READABLE = /^\/(|login|account|apply\/|contact\/|terms\/|privacy\/|pitch\/|pricing\/|learn\/|learn\/[a-z-]+\/|learn\/[a-z-]+\/[a-z-]+\/)$/;
const plain = (s) => s.replace(/<(script|style|svg)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&(rsquo|lsquo|#8217|#8216|#39);/g, "'").replace(/&(rdquo|ldquo|quot|#8220|#8221);/g, '"')
  .replace(/&(mdash|ndash|#8212|#8211);/g, "-").replace(/&[a-z#0-9]+;/gi, " ").replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[—–]/g, "-")
  .replace(/\s+/g, " ").trim().toLowerCase();

function listVoices(env) {
  if (!env.ELEVENLABS_KEY) return json({ voices: [] });
  return json({ voices: VOICES.filter((v) => voiceId(env, v)).map(({ key, name }) => ({ key, name })), langs: [...VOICE_LANGS] });
}

async function speak(request, env, url) {
  if (!env.ELEVENLABS_KEY) return json({ error: "off", message: "Studio voices aren't set up." }, 503);
  const b = await readJson(request);
  const v = VOICES.find((x) => x.key === b.voice), id = v && voiceId(env, v);
  const text = String(b.text || "").replace(/\s+/g, " ").trim();
  const page = String(b.page || "");
  const lang = b.lang && b.lang !== "en" ? String(b.lang) : "";   // The page is shown in this language
  if (!id || !text || text.length > 600 || !READABLE.test(page) || (lang && !VOICE_LANGS.has(lang))) return json({ error: "invalid" }, 400);
  const cacheKey = new Request(`https://staghunts.com/__voice/${v.key}/${lang ? lang + "/" : ""}${await sha256(text)}`);
  const hit = await caches.default.match(cacheKey);
  if (hit) return hit;
  // Only words that are on the public page (or its margin quotes) can be read.
  const pages = await Promise.all([env.ASSETS.fetch(new URL(page, url.origin)), env.ASSETS.fetch(new URL("/quotes.js", url.origin))]);
  const corpus = plain((await Promise.all(pages.map((r) => (r.ok ? r.text() : "")))).join(" "));
  if (!corpus.replace(/\s/g, "").includes(plain(text).replace(/\s/g, ""))) return json({ error: "not_on_page" }, 403);   // spacing between tags varies, words don't
  const ip = clientIp(request);
  if (!(await allow(env, `voice:${ip}`, 80, 86400)) || !(await allow(env, "voice:all", 300, 86400))) return json({ error: "rate_limited" }, 429);
  // In another language the English text (checked above) is translated the same way the page is, then spoken.
  const say = lang ? (await translateStrings(env, lang, [text]))[0] : text;
  if (!say) return json({ error: "voice_failed" }, 502);
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${id}?output_format=mp3_44100_96`, {
    method: "POST", headers: { "xi-api-key": env.ELEVENLABS_KEY, "content-type": "application/json", accept: "audio/mpeg" },
    body: JSON.stringify({ text: say, model_id: lang ? "eleven_multilingual_v2" : "eleven_turbo_v2_5" }),
  });
  if (!r.ok) return json({ error: "voice_failed" }, 502);
  const res = new Response(await r.arrayBuffer(), { headers: { "content-type": "audio/mpeg", "cache-control": "public, max-age=2592000" } });
  await caches.default.put(cacheKey, res.clone());
  return res;
}

// Translation (public pages only)
//
// Reading help can show a public page in about 100 languages. The page sends its English strings; only strings
// really found on that page (or the scripts it loads) are translated, by Claude (claudeJson with CLAUDE_QUICK),
// once per language, and kept in the translations table. Nothing from the members' app is sent.
const LANGS = new Set(("af am ar ast az ba be bg bn br bs ca ceb cs cy da de el es et fa ff fi fr fy ga gd gl gu ha he hi hr ht hu hy id ig " +
  "ilo is it ja jv ka kk km kn ko lb lg ln lo lt lv mg mk ml mn mr ms my ne nl no oc or pa pl ps pt ro ru sd si sk sl so sq sr su sv sw " +
  "ta th tl tn tr uk ur uz vi wo xh yi yo zh zu").split(" "));
// Languages the studio voices can speak (ElevenLabs eleven_multilingual_v2). Others are read in the device's own voice.
const VOICE_LANGS = new Set("en ja zh de hi fr ko pt it es id nl tr tl pl sv bg ro ar cs el fi hr ms sk da ta uk ru".split(" "));
const TRANSLATABLE = /^\/(|login|apply\/|apply\/well\/|contact\/|terms\/|privacy\/|pitch\/|pricing\/|learn\/|learn\/[a-z-]+\/|learn\/[a-z-]+\/[a-z-]+\/)$/;
const corpusCache = new Map();
const letters = (t) => String(t).toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
async function pageCorpus(env, url, page) {
  if (corpusCache.has(page)) return corpusCache.get(page);
  const r = await env.ASSETS.fetch(new URL(page, url.origin));
  const html = r.ok ? await r.text() : "";
  const srcs = new Set(["/a11y.js", "/i18n.js", "/quotes.js"]);
  for (const m of html.matchAll(/<script[^>]+src="(\/[^"?#]+\.js)/g)) srcs.add(m[1]);
  const js = await Promise.all([...srcs].map(async (s) => { const x = await env.ASSETS.fetch(new URL(s, url.origin)); return x.ok ? x.text() : ""; }));
  // Letters and digits only, page text plus the labels kept in attributes (aria-label, title…), so spacing, punctuation and
  // the way a page writes a character (&middot; or ·) never matter. A string passes only if all its letters are on the page.
  const attrs = [...html.matchAll(/\b(?:aria-label|title|alt|placeholder|value|content)="([^"]*)"/gi)].map((m) => m[1]);
  const c = letters([html.replace(/<[^>]*>/g, " "), ...attrs, ...js].join(" ").replace(/&[a-z]+;|&#[0-9]+;/gi, ""));
  corpusCache.set(page, c);
  return c;
}
// Every language goes to Claude (Llama 3.3 and
// m2m100 got the stag and hare wrong in tests). It is told to keep "may" as "may", 60 strings per
// call. Sentences with links or bold words come as one string with numbered tags, so the grammar holds together.
const LANG_NAMES = { af: "Afrikaans", am: "Amharic", ar: "Arabic", ast: "Asturian", az: "Azerbaijani", ba: "Bashkir", be: "Belarusian", bg: "Bulgarian", bn: "Bengali", br: "Breton", bs: "Bosnian", ca: "Catalan", ceb: "Cebuano", cs: "Czech", cy: "Welsh", da: "Danish", de: "German", el: "Greek", es: "Spanish", et: "Estonian", fa: "Persian", ff: "Fula", fi: "Finnish", fr: "French", fy: "Frisian", ga: "Irish", gd: "Scottish Gaelic", gl: "Galician", gu: "Gujarati", ha: "Hausa", he: "Hebrew", hi: "Hindi", hr: "Croatian", ht: "Haitian Creole", hu: "Hungarian", hy: "Armenian", id: "Indonesian", ig: "Igbo", ilo: "Ilocano", is: "Icelandic", it: "Italian", ja: "Japanese", jv: "Javanese", ka: "Georgian", kk: "Kazakh", km: "Khmer", kn: "Kannada", ko: "Korean", lb: "Luxembourgish", lg: "Ganda", ln: "Lingala", lo: "Lao", lt: "Lithuanian", lv: "Latvian", mg: "Malagasy", mk: "Macedonian", ml: "Malayalam", mn: "Mongolian", mr: "Marathi", ms: "Malay", my: "Burmese", ne: "Nepali", nl: "Dutch", no: "Norwegian (Bokmal)", oc: "Occitan", or: "Odia", pa: "Punjabi", pl: "Polish", ps: "Pashto", pt: "Portuguese", ro: "Romanian", ru: "Russian", sd: "Sindhi", si: "Sinhala", sk: "Slovak", sl: "Slovenian", so: "Somali", sq: "Albanian", sr: "Serbian (Cyrillic)", su: "Sundanese", sv: "Swedish", sw: "Swahili", ta: "Tamil", th: "Thai", tl: "Tagalog", tn: "Tswana", tr: "Turkish", uk: "Ukrainian", ur: "Urdu", uz: "Uzbek", vi: "Vietnamese", wo: "Wolof", xh: "Xhosa", yi: "Yiddish", yo: "Yoruba", zh: "Simplified Chinese", zu: "Zulu" };
async function modelTranslate(env, lang, strings) {
  const system = `You translate text from a website into ${LANG_NAMES[lang]}. The input is a JSON array of English strings; reply with {"t": [...]}, ` +
    `the translations in the same order, exactly one per input string. Keep the name "Stag Hunt" in English. Context: Stag Hunt is a network where investors share private deals, named after a game from game ` +
    `theory in which each hunter can catch a hare alone, or all hunters can work together to catch a stag (a male deer). Words like "stag", "hare", ` +
    `"hunt" and "hunter" are these animals and this game: translate them as such, never as the site's name. Keep numbers, prices, dates, emails, ` +
    `web addresses and the arrows or symbols as they are. Keep the meaning exact and never make a statement stronger or weaker: "may" stays "may", ` +
    `"can" stays "can", nothing becomes a promise. Short strings are buttons, labels or parts of one sentence split by links: translate them so they ` +
    `read naturally in place. Some strings carry numbered tags like <0>words</0> or <3/> (links, bold words, line breaks, ` +
    `checkboxes): keep every tag exactly once, with the same number, around the words that match, reordering them only if the grammar needs it. ` +
    `Plain, warm, everyday wording.`;
  try {
    // When Claude is busy (429 or 529), wait and ask again.
    let r;
    for (let wait = 1500; ; wait *= 2) {
      try { r = await claudeJson(env, { model: CLAUDE_QUICK, system, user: JSON.stringify(strings), maxTokens: 16000,
        schema: { type: "object", properties: { t: { type: "array", items: { type: "string" } } }, required: ["t"] } }); break; }
      catch (e) { if (![429, 529].includes(e.status) || wait > 12000) throw e; await new Promise((ok) => setTimeout(ok, wait + Math.random() * 500)); }
    }
    const t = r?.t;
    if (!Array.isArray(t) || t.length !== strings.length) return strings.map(() => null);
    const tags = (x) => (x.match(/<\/?\d+\/?>/g) || []).sort().join("");
    return t.map((x, i) => (typeof x === "string" && x.trim() && x.length <= strings[i].length * 4 + 40 && tags(x) === tags(strings[i]) ? x.replace(/\s+/g, " ").trim() : null));
  } catch { return strings.map(() => null); }
}
async function translateStrings(env, lang, strings) {
  const hashes = await Promise.all(strings.map((s) => sha256(s)));
  const got = new Map();
  for (let i = 0; i < hashes.length; i += 90) {
    const part = hashes.slice(i, i + 90);
    const { results } = await env.DB.prepare(`SELECT hash, text FROM translations WHERE lang = ? AND hash IN (${part.map(() => "?").join(",")})`).bind(lang, ...part).all();
    for (const row of results) got.set(row.hash, row.text);
  }
  const missing = strings.map((s, i) => [s, hashes[i]]).filter(([, h]) => !got.has(h));
  const fresh = [];
  // 60 strings a call, 2 calls at a time (the model allows a set number of calls a minute); whatever a call misses is
  // retried 10 at a time. What still fails stays
  // English (and is asked again next visit): English beats a wrong translation (m2m100 turned "seed rounds" into vegetables).
  const run = async (list, size) => {
    const groups = [];
    for (let i = 0; i < list.length; i += size) groups.push(list.slice(i, i + size));
    for (let g = 0; g < groups.length; g += 2) {
      await Promise.all(groups.slice(g, g + 2).map(async (grp) => {
        const t = await modelTranslate(env, lang, grp.map(([x]) => x));
        grp.forEach(([, h], i) => { if (t[i]) { got.set(h, t[i]); fresh.push([h, t[i]]); } });
      }));
    }
  };
  if (LANG_NAMES[lang] && missing.length) {
    await run(missing, 60);
    const left = missing.filter(([, h]) => !got.has(h));
    if (left.length) await run(left, 10);
  }
  if (fresh.length) await env.DB.batch(fresh.map(([h, t]) => env.DB.prepare("INSERT OR IGNORE INTO translations (lang, hash, text, created_at) VALUES (?, ?, ?, ?)").bind(lang, h, t, now())));
  return hashes.map((h) => got.get(h) ?? null);
}
async function translatePage(request, env, url) {
  // Not readJson: the Terms themselves name the words its filter refuses, and only text already on the page gets through.
  let b; try { b = await request.json(); } catch { b = {}; }
  const lang = String(b.lang || ""), page = String(b.page || "");
  if (!LANGS.has(lang) || lang === "en" || !TRANSLATABLE.test(page) || !Array.isArray(b.strings) || b.strings.length > 120) return json({ error: "invalid" }, 400);
  if (!(await allow(env, `tr:${clientIp(request)}`, 400, 3600))) return json({ error: "rate_limited" }, 429);
  const strings = [...new Set(b.strings.map((s) => String(s).replace(/\s+/g, " ").trim()).filter((s) => s.length > 1 && s.length <= 2000 && /\p{L}/u.test(s)))];
  const corpus = await pageCorpus(env, url, page);
  const ok = strings.filter((s) => { const l = letters(s.replace(/<\/?\d+\/?>/g, " ")); return l.length > 0 && corpus.includes(l); });
  const out = await translateStrings(env, lang, ok);
  const map = {};
  ok.forEach((s, i) => { if (out[i]) map[s] = out[i]; });
  return json({ lang, map });
}

// A video's English captions in another language, cue by cue, from the same saved translations as the pages.
// Only the site's own caption files can be asked for. Each language of each file is kept at the edge for a day.
async function translateCaptions(request, env, ctx, url, file) {
  const lang = url.searchParams.get("lang") || "";
  if (!LANGS.has(lang) || lang === "en") return new Response("Unknown language", { status: 400 });
  const cache = caches.default;
  const key = new Request(`https://staghunts.com/api/captions${file}?lang=${lang}&v=${encodeURIComponent(url.searchParams.get("v") || "")}`);
  const hit = await cache.match(key);
  if (hit) return hit;
  const src = await env.ASSETS.fetch(new URL(file, url.origin));
  if (!src.ok) return new Response("Not found", { status: 404 });
  const vtt = (await src.text()).replace(/\r\n?/g, "\n");
  if (!vtt.startsWith("WEBVTT")) return new Response("Not found", { status: 404 });
  if (!(await allow(env, `cap:${clientIp(request)}`, 120, 3600))) return new Response("Too many requests", { status: 429 });
  const blocks = vtt.split(/\n{2,}/).map((b) => {
    const lines = b.split("\n"), at = lines.findIndex((l) => l.includes("-->"));
    return at < 0 ? { raw: b } : { head: lines.slice(0, at + 1), text: lines.slice(at + 1).join(" ").replace(/\s+/g, " ").trim() };
  });
  const cues = blocks.filter((b) => b.text && /\p{L}/u.test(b.text)).slice(0, 400);
  const out = await translateStrings(env, lang, cues.map((b) => b.text));
  let complete = true;
  cues.forEach((b, i) => { if (out[i]) b.text = out[i]; else complete = false; });
  const body = blocks.map((b) => (b.raw != null ? b.raw : [...b.head, b.text].join("\n"))).join("\n\n") + "\n";
  // A file with lines still in English isn't kept, so the next viewer asks again for what's missing.
  const res = new Response(body, { headers: { "content-type": "text/vtt; charset=utf-8", "cache-control": complete ? "public, max-age=86400" : "no-store" } });
  if (complete) ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}

// Visit counts (public pages only)
// The site counts its
// own visits: day (UTC), page, the referring site's host name and the visitor's country. No IP address, no cookie, no
// script, nothing that identifies a person. Bots, link previews and prefetches aren't counted. Admins see the totals
// on /growth (GET /api/admin/visits). Rows older than 400 days go in the nightly cleanup.
const NOT_PEOPLE = /bot|crawl|spider|slurp|lighthouse|headless|preview|facebookexternalhit|embedly|curl|wget|python|httpclient|monitor|uptime|scan/i;
// PostHog traffic goes through this site so ad blockers that block PostHog's own hosts still let it through.
// The visitor's IP is passed on because cookieless mode needs it for the daily visitor hash; PostHog discards it after.
const STATS_PATH = "/hearth";
async function statsProxy(request, url) {
  const path = url.pathname.slice(STATS_PATH.length);
  const isAsset = path.startsWith("/static/") || path.startsWith("/array/");
  const target = new URL(path + url.search, isAsset ? "https://us-assets.i.posthog.com" : "https://us.i.posthog.com");
  const headers = new Headers(request.headers);
  headers.delete("cookie");
  if (!/^Bearer /i.test(headers.get("authorization") || "")) headers.delete("authorization");
  const ip = request.headers.get("cf-connecting-ip");
  if (ip) headers.set("x-forwarded-for", ip);
  const init = { method: request.method, headers, redirect: "manual" };
  if (request.method !== "GET" && request.method !== "HEAD") init.body = request.body;
  if (isAsset) init.cf = { cacheEverything: true };
  return fetch(new Request(target, init));
}

async function countVisit(request, env, url) {
  try {
    const ua = request.headers.get("user-agent") || "";
    if (!ua || NOT_PEOPLE.test(ua) || /prefetch|prerender/i.test(request.headers.get("sec-purpose") || request.headers.get("purpose") || "")) return;
    let ref = "";
    try { ref = new URL(request.headers.get("referer") || "").hostname.replace(/^www\./, "").slice(0, 80); } catch {}
    const country = String(request.cf?.country || "").slice(0, 2);
    await env.DB.prepare("INSERT INTO page_views (day, path, ref, country, n) VALUES (?, ?, ?, ?, 1) ON CONFLICT(day, path, ref, country) DO UPDATE SET n = n + 1")
      .bind(new Date().toISOString().slice(0, 10), url.pathname, ref, country).run();
  } catch {}
}
async function visitStats(env) {
  const since = new Date(Date.now() - 29 * 86400e3).toISOString().slice(0, 10);
  const q = (sql) => env.DB.prepare(sql).bind(since).all().then((r) => r.results);
  const [days, pages, refs, countries] = await Promise.all([
    q("SELECT day, SUM(n) AS n FROM page_views WHERE day >= ? GROUP BY day ORDER BY day"),
    q("SELECT path, SUM(n) AS n FROM page_views WHERE day >= ? GROUP BY path ORDER BY n DESC LIMIT 25"),
    q("SELECT ref, SUM(n) AS n FROM page_views WHERE day >= ? AND ref NOT IN ('', 'staghunts.com') GROUP BY ref ORDER BY n DESC LIMIT 15"),
    q("SELECT country, SUM(n) AS n FROM page_views WHERE day >= ? GROUP BY country ORDER BY n DESC LIMIT 15"),
  ]);
  return json({ since, days, pages, refs, countries });
}

// The paper's live record
// Public counts for the Stag Hunt paper (jonathanmanta.com/stag-hunt) and staghunts.com.
// Counts only: no names, emails, deals or dollar amounts. Demo accounts and their sample deals
// are left out, as in the paper's Table 7. Cached at the edge for 5 minutes.
const PAPER_ORIGINS = ["https://jonathanmanta.com", "https://www.jonathanmanta.com", "https://staghunts.com", "https://www.staghunts.com"];

function paperCors(request) {
  const origin = request.headers.get("Origin") || "";
  return PAPER_ORIGINS.includes(origin)
    ? { "Access-Control-Allow-Origin": origin, "Vary": "Origin", "Access-Control-Allow-Methods": "GET, OPTIONS" }
    : {};
}

async function paperRecord(request, env) {
  const cache = caches.default;
  const key = new Request("https://staghunts.com/api/paper/record");
  let res = await cache.match(key);
  if (!res) {
    const row = await env.DB.prepare(`
      WITH real_deals AS (
        SELECT d.* FROM deals d JOIN users u ON u.id = d.poster_id
        WHERE u.demo = 0 AND d.application_id IS NULL
      ),
      real_calls AS (
        SELECT sc.* FROM scores sc JOIN users u ON u.id = sc.member_id JOIN real_deals d ON d.id = sc.deal_id
        WHERE u.demo = 0
      ),
      stated AS (
        SELECT DISTINCT s.user_id FROM investor_statements s JOIN users u ON u.id = s.user_id
        WHERE u.demo = 0 AND s.basis <> 'none'
      )
      SELECT
        (SELECT COUNT(*) FROM users WHERE demo = 0 AND status = 'active') AS members,
        (SELECT COUNT(*) FROM stated) AS with_statement,
        (SELECT COUNT(DISTINCT poster_id) FROM real_deals WHERE poster_id IN (SELECT user_id FROM stated)) AS sharers_with_statement,
        (SELECT COUNT(*) FROM real_deals) AS deals_shared,
        (SELECT COUNT(*) FROM real_deals d WHERE EXISTS
           (SELECT 1 FROM real_calls c WHERE c.deal_id = d.id AND c.yes = 1 AND c.member_id <> d.poster_id)) AS deals_live,
        (SELECT COUNT(*) FROM applications) AS founder_apps,
        (SELECT COUNT(*) FROM real_calls) AS calls,
        (SELECT COUNT(*) FROM (SELECT deal_id FROM real_calls GROUP BY deal_id HAVING COUNT(*) >= 3)) AS deals_3plus_calls,
        (SELECT COUNT(*) FROM (SELECT deal_id FROM real_calls GROUP BY deal_id
           HAVING COUNT(*) >= 3 AND SUM(yes) > 0 AND SUM(yes) < COUNT(*))) AS deals_split,
        (SELECT COUNT(*) FROM investments i JOIN users u ON u.id = i.member_id JOIN real_deals d ON d.id = i.deal_id
           WHERE u.demo = 0) AS investments,
        (SELECT COUNT(*) FROM investments i JOIN users u ON u.id = i.member_id JOIN real_deals d ON d.id = i.deal_id
           WHERE u.demo = 0 AND i.member_id <> d.poster_id) AS cross_investments,
        (SELECT COUNT(*) FROM real_deals WHERE outcome IS NOT NULL) AS outcomes
    `).first();
    res = new Response(JSON.stringify({ as_of: new Date().toISOString(), baseline_date: "2026-11-26", ...row }), {
      headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=300" },
    });
    await cache.put(key, res.clone());
  }
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(paperCors(request))) out.headers.set(k, v);
  return out;
}

