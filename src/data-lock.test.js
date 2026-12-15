import { test } from "node:test";
import assert from "node:assert/strict";
import { checkoutFields, dataLockEvent, tierPrice, DATA_TIERS } from "./data-lock.js";

test("checkout charges each tier's first month, with the refund terms", () => {
  for (const [tier, cents] of [["individual", 25000], ["family", 100000], ["institutional", 500000]]) {
    const f = Object.fromEntries(checkoutFields({ tier, email: "a@b.co", origin: "https://staghunts.com" }));
    assert.equal(f.mode, "payment");
    assert.equal(f["line_items[0][price_data][unit_amount]"], String(cents));
    assert.equal(f["line_items[0][price_data][currency]"], "usd");
    assert.equal(f["metadata[kind]"], "data_lock");
    assert.equal(f["metadata[tier]"], tier);
    assert.equal(f["payment_intent_data[metadata][tier]"], tier);
    assert.equal(f.customer_email, "a@b.co");
    assert.equal(f.customer_creation, "always");
    assert.equal(f["payment_intent_data[setup_future_usage]"], "off_session"); // card saved for monthly billing
    assert.match(f["custom_text[submit][message]"], /Full refund any time before then/);
    assert.equal(f.success_url, `https://staghunts.com/pricing/?data=paid&tier=${tier}#data`);
    assert.equal(f.cancel_url, "https://staghunts.com/pricing/#data");
  }
  assert.throws(() => checkoutFields({ tier: "growth", email: "a@b.co", origin: "x" }));
});

test("prices read like the site", () => {
  assert.equal(tierPrice("individual"), "$250");
  assert.equal(tierPrice("family"), "$1,000");
  assert.equal(tierPrice("institutional"), "$5,000");
  assert.equal(tierPrice("nope"), null);
  assert.equal(Object.keys(DATA_TIERS).length, 3);
});

const session = (extra = {}) => ({ type: "checkout.session.completed", data: { object: {
  id: "cs_1", payment_status: "paid", amount_total: 25000, currency: "usd", payment_intent: "pi_1", customer: "cus_1",
  customer_details: { email: "A@B.co" }, metadata: { kind: "data_lock", tier: "individual" }, livemode: false, ...extra } } });

test("a paid Data checkout becomes a lock", () => {
  assert.deepEqual(dataLockEvent(session()), { paid: { session_id: "cs_1", email: "a@b.co", tier: "individual", amount: 25000,
    currency: "usd", payment_intent: "pi_1", customer: "cus_1", livemode: false } });
});

test("unpaid, other products and unknown tiers are ignored", () => {
  assert.equal(dataLockEvent(session({ payment_status: "unpaid" })), null);
  assert.equal(dataLockEvent(session({ metadata: { kind: "other", tier: "individual" } })), null);
  assert.equal(dataLockEvent(session({ metadata: { kind: "data_lock", tier: "growth" } })), null);
  assert.equal(dataLockEvent({ type: "invoice.paid", data: { object: {} } }), null);
  assert.equal(dataLockEvent({}), null);
});

test("a full refund is picked up by payment intent", () => {
  assert.deepEqual(dataLockEvent({ type: "charge.refunded", data: { object: { refunded: true, payment_intent: "pi_1" } } }), { refunded: "pi_1" });
  assert.equal(dataLockEvent({ type: "charge.refunded", data: { object: { refunded: false, payment_intent: "pi_1" } } }), null);
});
