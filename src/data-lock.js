// Stag Hunt Data: pay today to keep today's price.
// Data isn't open yet. Someone pays their first month now through Stripe Checkout; monthly billing starts
// when Data opens, and they can get a full refund any time before then.
// Checkout saves the card to the Stripe customer (setup_future_usage off_session, Dec 15), so the monthly plan can be
// started on that card when Data opens; data_locks keeps the customer id.
// Prices are sent inline (price_data), so nothing has to be set up in Stripe first.
// Needs the secret STRIPE_CHECKOUT_KEY: a restricted Stripe key with Write on Checkout Sessions
// (rk_test_... while testing, rk_live_... in production). Without it the button says payments aren't on yet.

const STRIPE_VERSION = "2024-06-20";

export const DATA_TIERS = {
  individual: { name: "Individual investor", cents: 25000 },
  family: { name: "Family office or small team", cents: 100000 },
  institutional: { name: "Institutional firm", cents: 500000 },
};

const dollars = (c) => "$" + (c / 100).toLocaleString("en-US");

// The form fields Stripe's Checkout Sessions API takes, as [key, value] pairs. Pure, so it can be tested.
export function checkoutFields({ tier, email, origin }) {
  const t = DATA_TIERS[tier];
  if (!t) throw new Error("unknown tier");
  const price = dollars(t.cents);
  return [
    ["mode", "payment"],
    ["customer_email", email],
    ["customer_creation", "always"],
    ["line_items[0][quantity]", "1"],
    ["line_items[0][price_data][currency]", "usd"],
    ["line_items[0][price_data][unit_amount]", String(t.cents)],
    ["line_items[0][price_data][product_data][name]", `Stag Hunt Data: ${t.name}, first month`],
    ["line_items[0][price_data][product_data][description]",
      `Keeps ${price} a month. Monthly billing starts when Data opens. Full refund any time before then.`],
    ["payment_intent_data[setup_future_usage]", "off_session"], // saves the card, so monthly billing can start when Data opens
    ["payment_intent_data[receipt_email]", email],               // Stripe emails a receipt (live mode only)
    ["payment_intent_data[description]", `Stag Hunt Data first month (${t.name}, ${price} a month)`],
    ["payment_intent_data[metadata][kind]", "data_lock"],
    ["payment_intent_data[metadata][tier]", tier],
    ["metadata[kind]", "data_lock"],
    ["metadata[tier]", tier],
    ["custom_text[submit][message]",
      "This pays your first month and keeps today's price. Monthly billing starts when Data opens. Full refund any time before then: email jonathan@staghunts.com."],
    ["success_url", `${origin}/pricing/?data=paid&tier=${tier}#data`],
    ["cancel_url", `${origin}/pricing/#data`],
  ];
}

export async function createDataCheckout(key, { tier, email, origin }) {
  const r = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "stripe-version": STRIPE_VERSION, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(checkoutFields({ tier, email, origin })).toString(),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.url) {
    const e = new Error((d.error && d.error.message) || `Stripe ${r.status}`);
    e.status = r.status; throw e;
  }
  return d.url;
}

// What a Stripe webhook event means for Data locks. Pure, so it can be tested.
// { paid: {...} } for a finished first-month payment, { refunded: payment_intent } for a refund, else null.
export function dataLockEvent(ev) {
  const o = ev && ev.data && ev.data.object;
  if (!o) return null;
  if (ev.type === "checkout.session.completed" || ev.type === "checkout.session.async_payment_succeeded") {
    if (!o.metadata || o.metadata.kind !== "data_lock" || o.payment_status !== "paid") return null;
    const tier = DATA_TIERS[o.metadata.tier] ? o.metadata.tier : null;
    if (!tier) return null;
    return { paid: {
      session_id: o.id,
      email: String((o.customer_details && o.customer_details.email) || o.customer_email || "").toLowerCase(),
      tier, amount: o.amount_total, currency: o.currency,
      payment_intent: typeof o.payment_intent === "string" ? o.payment_intent : (o.payment_intent && o.payment_intent.id) || null,
      customer: typeof o.customer === "string" ? o.customer : (o.customer && o.customer.id) || null,
      livemode: !!o.livemode,
    } };
  }
  if (ev.type === "charge.refunded" && o.refunded && o.payment_intent) {
    return { refunded: typeof o.payment_intent === "string" ? o.payment_intent : o.payment_intent.id };
  }
  return null;
}

export const tierPrice = (tier) => (DATA_TIERS[tier] ? dollars(DATA_TIERS[tier].cents) : null);
