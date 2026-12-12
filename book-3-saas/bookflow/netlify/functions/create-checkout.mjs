// Starts a Stripe Checkout page for a studio owner to subscribe to a plan.
// Called by the app: POST /.netlify/functions/create-checkout  { studioId, plan }
import { stripe, adminDb, PRICES, siteUrl, json, requireUser, requireOwner } from "../lib/shared.mjs";

export default async (req) => {
  if (req.method !== "POST") return json(405, { error: "Use POST" });
  const user = await requireUser(req);
  if (!user) return json(401, { error: "Please log in again" });

  const { studioId, plan } = await req.json().catch(() => ({}));
  const price = PRICES()[plan];
  if (!studioId || !price) return json(400, { error: "Unknown plan" });
  if (!(await requireOwner(user, studioId))) return json(403, { error: "Only the studio owner can change the plan" });

  const db = adminDb();
  const { data: studio } = await db.from("studios").select("id, name, slug, stripe_customer_id, status").eq("id", studioId).single();
  if (studio.status === "active") return json(400, { error: "You already have a subscription. Use Manage billing to change it." });

  const s = stripe();
  let customer = studio.stripe_customer_id;
  if (!customer) {
    const c = await s.customers.create({ email: user.email, name: studio.name, metadata: { studio_id: studio.id } });
    customer = c.id;
    await db.from("studios").update({ stripe_customer_id: customer }).eq("id", studio.id);
  }

  const session = await s.checkout.sessions.create({
    mode: "subscription",
    customer,
    line_items: [{ price, quantity: 1 }],
    client_reference_id: studio.id,
    subscription_data: { metadata: { studio_id: studio.id } },
    allow_promotion_codes: true,
    success_url: `${siteUrl()}/app.html#billing?paid=1`,
    cancel_url: `${siteUrl()}/app.html#billing`,
  });
  return json(200, { url: session.url });
};
