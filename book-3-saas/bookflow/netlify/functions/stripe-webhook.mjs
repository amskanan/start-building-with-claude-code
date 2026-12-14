// Stripe calls this address whenever something happens to a subscription.
// It is the ONLY place that changes a studio's plan and status.
// Stripe address to enter: https://YOUR-SITE/.netlify/functions/stripe-webhook
import { stripe, adminDb, PRICES, json } from "../lib/shared.mjs";

const RELEVANT = new Set([
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.paid",
  "invoice.payment_failed",
]);

export default async (req) => {
  if (req.method !== "POST") return json(405, { error: "Use POST" });
  const s = stripe();

  // 1. Prove the message really comes from Stripe (signed with our webhook secret)
  let event;
  try {
    const raw = await req.text();
    event = await s.webhooks.constructEventAsync(raw, req.headers.get("stripe-signature"), process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.log("Rejected webhook:", err.message);
    return json(400, { error: "Invalid signature" });
  }
  if (!RELEVANT.has(event.type)) return json(200, { ignored: event.type });

  // 2. Find the subscription this event is about
  const obj = event.data.object;
  // (Newer Stripe API versions keep an invoice's subscription under parent.subscription_details.)
  const subscriptionId = obj.object === "subscription" ? obj.id
    : obj.subscription || obj.parent?.subscription_details?.subscription;
  if (!subscriptionId) return json(200, { ok: true });

  // 3. Ask Stripe for the subscription's CURRENT state. Events can arrive in any order,
  //    so we never trust the event alone.
  const sub = await s.subscriptions.retrieve(subscriptionId);
  const studioId = sub.metadata?.studio_id || obj.client_reference_id;
  if (!studioId) return json(200, { ok: true, note: "No studio on this subscription" });

  const priceId = sub.items.data[0]?.price?.id;
  const prices = PRICES();
  const plan = priceId === prices.pro ? "pro" : priceId === prices.starter ? "starter" : "starter";
  const status = { active: "active", trialing: "active", past_due: "past_due", unpaid: "past_due",
    canceled: "canceled", incomplete_expired: "canceled" }[sub.status];
  if (!status) return json(200, { ok: true, note: `Waiting: subscription is ${sub.status}` });

  // 4. Save it. Only this function, with the secret key, can change billing columns.
  const { error } = await adminDb().from("studios").update({
    plan: status === "canceled" ? "trial" : plan,
    status,
    stripe_customer_id: sub.customer,
    stripe_subscription_id: sub.id,
  }).eq("id", studioId);
  if (error) {
    console.log("Database update failed:", error.message);
    return json(500, { error: "Database update failed" }); // Stripe will retry later
  }
  return json(200, { ok: true, studioId, plan, status });
};
