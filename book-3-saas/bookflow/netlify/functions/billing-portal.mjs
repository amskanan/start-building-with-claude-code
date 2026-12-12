// Opens Stripe's customer portal, where owners update cards, download invoices or cancel.
// Called by the app: POST /.netlify/functions/billing-portal  { studioId }
import { stripe, adminDb, siteUrl, json, requireUser, requireOwner } from "../lib/shared.mjs";

export default async (req) => {
  if (req.method !== "POST") return json(405, { error: "Use POST" });
  const user = await requireUser(req);
  if (!user) return json(401, { error: "Please log in again" });
  const { studioId } = await req.json().catch(() => ({}));
  if (!studioId || !(await requireOwner(user, studioId))) return json(403, { error: "Only the studio owner can manage billing" });

  const { data: studio } = await adminDb().from("studios").select("stripe_customer_id").eq("id", studioId).single();
  if (!studio?.stripe_customer_id) return json(400, { error: "No billing account yet. Choose a plan first." });

  const session = await stripe().billingPortal.sessions.create({
    customer: studio.stripe_customer_id,
    return_url: `${siteUrl()}/app.html#billing`,
  });
  return json(200, { url: session.url });
};
