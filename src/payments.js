// Payments for the admin page (Dec 8, 2026). Reads Stripe directly; nothing is stored in D1.
// Needs the secret STRIPE_SECRET_KEY: a restricted, read-only Stripe key (rk_live_...) with Read on
// Charges, Customers, Invoices, Products, Prices, Subscriptions and Balance. Without it the page says how to connect.
// Weeks run Monday to Sunday, Eastern time. Money is in cents until the page formats it.

const STRIPE_VERSION = "2024-06-20";   // pinned so charge.invoice and subscription.current_period_end keep their shape
const PAGE = 100, MAX_PAGES = 10;      // up to 1,000 of each object; plenty for now
const WEEKS = 12;

async function stripeGet(key, path, params = {}) {
  const u = new URL("https://api.stripe.com/v1/" + path);
  for (const [k, v] of Object.entries(params)) (Array.isArray(v) ? v : [v]).forEach((x) => u.searchParams.append(k, x));
  const r = await fetch(u, { headers: { authorization: `Bearer ${key}`, "stripe-version": STRIPE_VERSION } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error((d.error && d.error.message) || `Stripe ${r.status}`);
    e.status = r.status; throw e;
  }
  return d;
}
async function stripeAll(key, path, params = {}) {
  const out = [];
  let after = null;
  for (let i = 0; i < MAX_PAGES; i++) {
    const d = await stripeGet(key, path, { ...params, limit: PAGE, ...(after ? { starting_after: after } : {}) });
    out.push(...d.data);
    if (!d.has_more || !d.data.length) break;
    after = d.data[d.data.length - 1].id;
  }
  return out;
}

// "2026-12-08" for a unix time, in Eastern time.
const ET = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });
export const etDay = (t) => ET.format(new Date(t * 1000));
// The Monday (Eastern) that starts t's week, as "YYYY-MM-DD".
export function weekOf(t) {
  const [y, m, d] = etDay(t).split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d));
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}
const addDays = (iso, n) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

// What a subscription is worth a month, in cents.
export function monthly(price, qty = 1) {
  const r = price && price.recurring;
  if (!r || price.unit_amount == null) return 0;
  const per = { day: 365 / 12, week: 52 / 12, month: 1, year: 1 / 12 }[r.interval] || 0;
  return Math.round((price.unit_amount * qty * per) / (r.interval_count || 1));
}

// Turns raw Stripe lists into everything the page shows. Pure, so it can be tested.
export function summarize({ charges, invoices, subs, products, balance, nowT }) {
  const pname = new Map(products.map((p) => [p.id, p.name]));
  const invProduct = new Map(invoices.map((inv) => {
    const ids = [...new Set(((inv.lines && inv.lines.data) || []).map((l) => l.price && (typeof l.price.product === "string" ? l.price.product : l.price.product && l.price.product.id)).filter(Boolean))];
    return [inv.id, ids];
  }));
  const productOf = (c) => {
    const ids = c.invoice ? invProduct.get(typeof c.invoice === "string" ? c.invoice : c.invoice.id) : null;
    if (ids && ids.length) return ids.map((id) => pname.get(id) || id).join(" + ");
    return c.description || "One-time payment";
  };
  const thisWeek = weekOf(nowT), lastWeek = addDays(thisWeek, -7);
  const monthKey = etDay(nowT).slice(0, 7);

  // Payments
  const pay = charges.map((c) => {
    const bt = c.balance_transaction && typeof c.balance_transaction === "object" ? c.balance_transaction : null;
    return {
      id: c.id, t: c.created, week: weekOf(c.created), month: etDay(c.created).slice(0, 7),
      email: (c.billing_details && c.billing_details.email) || c.receipt_email || null,
      name: (c.billing_details && c.billing_details.name) || null,
      product: productOf(c), status: c.status, amount: c.amount, refunded: c.amount_refunded || 0,
      fee: bt ? bt.fee : 0, currency: c.currency, failure: c.failure_message || null,
      receipt_url: c.receipt_url || null,
    };
  });
  const ok = pay.filter((p) => p.status === "succeeded");
  const sum = (list) => {
    const gross = list.reduce((a, p) => a + p.amount, 0), refunds = list.reduce((a, p) => a + p.refunded, 0), fees = list.reduce((a, p) => a + p.fee, 0);
    return { gross, refunds, fees, net: gross - refunds - fees, count: list.length };
  };
  const totals = {
    this_week: sum(ok.filter((p) => p.week === thisWeek)),
    last_week: sum(ok.filter((p) => p.week === lastWeek)),
    this_month: sum(ok.filter((p) => p.month === monthKey)),
    last_30: sum(ok.filter((p) => p.t >= nowT - 30 * 86400)),
    all_time: sum(ok),
  };
  const weeks = [];
  for (let i = WEEKS - 1; i >= 0; i--) {
    const w = addDays(thisWeek, -7 * i), list = ok.filter((p) => p.week === w);
    const s = subs.filter((x) => weekOf(x.created) === w).length, ended = subs.filter((x) => x.ended_at && weekOf(x.ended_at) === w).length;
    weeks.push({ week: w, ...sum(list), new_subs: s, ended_subs: ended });
  }
  const failed = pay.filter((p) => p.status === "failed");

  // Subscriptions
  const live = new Set(["active", "trialing", "past_due"]);
  const sublist = subs.map((s) => {
    const items = (s.items && s.items.data) || [];
    const cust = s.customer && typeof s.customer === "object" ? s.customer : null;
    return {
      id: s.id, status: s.status, email: cust ? cust.email : null, name: cust ? cust.name : null,
      product: items.map((it) => pname.get(typeof it.price.product === "string" ? it.price.product : it.price.product.id) || "Plan").join(" + "),
      amount: items.reduce((a, it) => a + (it.price.unit_amount || 0) * (it.quantity || 1), 0),
      interval: items[0] && items[0].price.recurring ? items[0].price.recurring.interval : null,
      monthly: live.has(s.status) ? items.reduce((a, it) => a + monthly(it.price, it.quantity || 1), 0) : 0,
      started: s.start_date || s.created, created: s.created,
      renews: s.cancel_at_period_end ? null : s.current_period_end, ends: s.cancel_at_period_end ? s.current_period_end : (s.ended_at || null),
      cancel_at_period_end: !!s.cancel_at_period_end, canceled_at: s.canceled_at || null,
    };
  }).sort((a, b) => b.created - a.created);
  const active = sublist.filter((s) => live.has(s.status));
  const byProduct = {};
  for (const s of sublist) {
    const k = s.product, r = (byProduct[k] ||= { product: k, active: 0, mrr: 0, ending: 0, ended: 0, revenue: 0 });
    if (live.has(s.status)) { r.active++; r.mrr += s.monthly; if (s.cancel_at_period_end) r.ending++; }
    else if (s.status === "canceled") r.ended++;
  }
  for (const p of ok) { const r = (byProduct[p.product] ||= { product: p.product, active: 0, mrr: 0, ending: 0, ended: 0, revenue: 0 }); r.revenue += p.amount - p.refunded; }
  const mrr = active.reduce((a, s) => a + s.monthly, 0);
  const endedThisMonth = sublist.filter((s) => s.status === "canceled" && s.ends && etDay(s.ends).slice(0, 7) === monthKey).length;

  const bal = (arr) => (arr || []).filter((b) => b.currency === "usd").reduce((a, b) => a + b.amount, 0);
  return {
    connected: true, now: nowT, this_week: thisWeek,
    totals, weeks,
    subscriptions: {
      active: active.length, mrr, arr: mrr * 12,
      ending: active.filter((s) => s.cancel_at_period_end).length,
      past_due: sublist.filter((s) => s.status === "past_due").length,
      new_this_week: sublist.filter((s) => weekOf(s.created) === thisWeek).length,
      ended_this_week: sublist.filter((s) => s.status === "canceled" && s.ends && weekOf(s.ends) === thisWeek).length,
      ended_this_month: endedThisMonth,
      list: sublist,
    },
    products: Object.values(byProduct).sort((a, b) => b.mrr - a.mrr || b.revenue - a.revenue),
    payments: pay.sort((a, b) => b.t - a.t).slice(0, 100),
    failed: { count: failed.length, this_week: failed.filter((p) => p.week === thisWeek).length },
    customers: new Set(ok.map((p) => (p.email || "").toLowerCase()).filter(Boolean)).size,
    balance: balance ? { available: bal(balance.available), pending: bal(balance.pending) } : null,
    truncated: charges.length >= PAGE * MAX_PAGES,
  };
}

export async function paymentStats(env, json) {
  const key = String(env.STRIPE_SECRET_KEY || "").trim();
  if (!key) return json({ connected: false, reason: "no_key" });
  try {
    const [charges, invoices, subs, products, balance] = await Promise.all([
      stripeAll(key, "charges", { "expand[]": "data.balance_transaction" }),
      stripeAll(key, "invoices"),
      stripeAll(key, "subscriptions", { status: "all", "expand[]": "data.customer" }),
      stripeAll(key, "products"),
      stripeGet(key, "balance").catch(() => null),
    ]);
    return json({ ...summarize({ charges, invoices, subs, products, balance, nowT: Math.floor(Date.now() / 1000) }), test_mode: key.includes("_test_") });
  } catch (e) {
    console.error("stripe payments", e && e.message);
    return json({ connected: false, reason: e.status === 401 ? "bad_key" : e.status === 403 ? "missing_permission" : "stripe_error", message: String(e.message || "").slice(0, 200) });
  }
}
