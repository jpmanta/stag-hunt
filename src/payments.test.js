import { test } from "node:test";
import assert from "node:assert/strict";
import { summarize, weekOf, monthly, etDay } from "./payments.js";

// Tue Dec 8, 2026, 4pm UTC (11am Eastern)
const NOW = Date.UTC(2026, 11, 8, 16) / 1000;
const day = 86400;
const products = [{ id: "prod_w", name: "Stag Hunt Weekly" }, { id: "prod_s", name: "Stag Hunt Weekly (Students)" }];
const price = (p, amt, interval) => ({ product: p, unit_amount: amt, recurring: { interval, interval_count: 1 } });
const inv = (id, p) => ({ id, lines: { data: [{ price: { product: p } }] } });
const charge = (id, t, amt, invId, extra = {}) => ({ id, created: t, amount: amt, amount_refunded: 0, status: "succeeded", invoice: invId, currency: "usd",
  billing_details: { email: id + "@x.com" }, balance_transaction: { fee: Math.round(amt * 0.029) + 30 }, ...extra });

test("weeks start Monday, Eastern time", () => {
  assert.equal(weekOf(NOW), "2026-12-07");
  // Monday 3am UTC is still Sunday evening in New York
  assert.equal(weekOf(Date.UTC(2026, 11, 7, 3) / 1000), "2026-11-30");
  assert.equal(etDay(NOW), "2026-12-08");
});

test("monthly value of yearly and monthly plans", () => {
  assert.equal(monthly(price("p", 1000, "month")), 1000);
  assert.equal(monthly(price("p", 10000, "year")), 833);
  assert.equal(monthly(price("p", 1200, "year")), 100);
  assert.equal(monthly({ unit_amount: 500 }), 0);
});

test("totals, refunds, products and subscriptions", () => {
  const charges = [
    charge("a", NOW - 3600, 1000, "in_a"),                                   // this week, Weekly monthly
    charge("b", NOW - 8 * day, 10000, "in_b"),                               // last week, Weekly yearly
    charge("c", NOW - 2 * 3600, 1200, "in_c", { amount_refunded: 1200 }),    // this week, student, refunded
    charge("d", NOW - 7200, 1000, null, { status: "failed", balance_transaction: null }),
  ];
  const invoices = [inv("in_a", "prod_w"), inv("in_b", "prod_w"), inv("in_c", "prod_s")];
  const subs = [
    { id: "s1", status: "active", created: NOW - 3600, customer: { email: "a@x.com" }, items: { data: [{ price: price("prod_w", 1000, "month"), quantity: 1 }] }, current_period_end: NOW + 30 * day },
    { id: "s2", status: "active", created: NOW - 8 * day, cancel_at_period_end: true, customer: { email: "b@x.com" }, items: { data: [{ price: price("prod_w", 10000, "year"), quantity: 1 }] }, current_period_end: NOW + 300 * day },
    { id: "s3", status: "canceled", created: NOW - 7200, ended_at: NOW - 3600, customer: { email: "c@x.com" }, items: { data: [{ price: price("prod_s", 1200, "year"), quantity: 1 }] } },
  ];
  const s = summarize({ charges, invoices, subs, products, balance: { available: [{ currency: "usd", amount: 500 }], pending: [] }, nowT: NOW });
  assert.equal(s.totals.this_week.gross, 2200);
  assert.equal(s.totals.this_week.refunds, 1200);
  assert.equal(s.totals.this_week.count, 2);
  assert.equal(s.totals.last_week.gross, 10000);
  assert.equal(s.totals.all_time.gross, 12200);
  assert.equal(s.failed.count, 1);
  assert.equal(s.subscriptions.active, 2);
  assert.equal(s.subscriptions.mrr, 1000 + 833);
  assert.equal(s.subscriptions.ending, 1);
  assert.equal(s.subscriptions.new_this_week, 2);
  assert.equal(s.subscriptions.ended_this_week, 1);
  assert.equal(s.weeks.length, 12);
  assert.equal(s.weeks.at(-1).week, "2026-12-07");
  assert.equal(s.weeks.at(-1).gross, 2200);
  const weekly = s.products.find((p) => p.product === "Stag Hunt Weekly");
  assert.equal(weekly.active, 2);
  assert.equal(weekly.revenue, 11000);
  assert.equal(s.products.find((p) => p.product === "Stag Hunt Weekly (Students)").revenue, 0);
  assert.equal(s.payments[0].id, "a");
  assert.equal(s.payments.find((p) => p.id === "c").product, "Stag Hunt Weekly (Students)");
  assert.equal(s.customers, 3);
  assert.equal(s.balance.available, 500);
});
