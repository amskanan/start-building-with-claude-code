// Sends a welcome email to a new studio owner, with Resend.
// Called by the app right after a studio is created: POST /.netlify/functions/welcome-email { studioId }
import { adminDb, siteUrl, json, requireUser, requireOwner } from "../lib/shared.mjs";

export default async (req) => {
  if (req.method !== "POST") return json(405, { error: "Use POST" });
  const user = await requireUser(req);
  if (!user) return json(401, { error: "Please log in again" });
  const { studioId } = await req.json().catch(() => ({}));
  if (!studioId || !(await requireOwner(user, studioId))) return json(403, { error: "Not allowed" });

  const { data: studio } = await adminDb().from("studios").select("name, slug, trial_ends_at").eq("id", studioId).single();
  const link = `${siteUrl()}/s/${studio.slug}`;
  const ends = new Date(studio.trial_ends_at).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
  const name = studio.name.replace(/[<>&"]/g, "");

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM || "BookFlow <hello@example.com>",
      to: user.email,
      subject: `Welcome to BookFlow, ${name}!`,
      html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#1b1f3b">
        <h1 style="color:#4f46e5">Welcome to BookFlow</h1>
        <p>${name} is ready. Your free trial runs until <strong>${ends}</strong>.</p>
        <p>Three steps to your first booking:</p>
        <ol><li>Add this week's classes</li><li>Share your booking page with members</li><li>Watch the bookings arrive</li></ol>
        <p><a href="${link}" style="background:#4f46e5;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">See your booking page</a></p>
        <p style="color:#6b7280;font-size:13px">Questions? Just reply to this email.</p></div>`,
    }),
  });
  if (!res.ok) return json(502, { error: "Email could not be sent" });
  return json(200, { ok: true });
};
