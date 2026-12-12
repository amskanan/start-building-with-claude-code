// Shared helpers for BookFlow's server functions.
// These run on Netlify's servers, never on people's phones, so they may use secret keys.
// The keys come from Netlify's environment variables, never from files in Git.
import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";

const env = (name) => {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
};

export const stripe = () =>
  new Stripe(env("STRIPE_SECRET_KEY"), { httpClient: Stripe.createFetchHttpClient() });

// Admin access to Supabase: skips Row Level Security, so use it carefully and only here
export const adminDb = () =>
  createClient(env("SUPABASE_URL"), env("SUPABASE_SECRET_KEY"), { auth: { persistSession: false } });

export const PRICES = () => ({ starter: env("STRIPE_PRICE_STARTER"), pro: env("STRIPE_PRICE_PRO") });
export const siteUrl = () => process.env.URL || "http://localhost:8888";

export const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// Who is calling? The app sends the member's login token; Supabase tells us who it belongs to.
export async function requireUser(req) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
  if (!token) return null;
  const { data, error } = await adminDb().auth.getUser(token);
  return error ? null : data.user;
}

// Is this user the owner of this studio?
export async function requireOwner(user, studioId) {
  const { data } = await adminDb().from("memberships").select("role")
    .eq("studio_id", studioId).eq("user_id", user.id).maybeSingle();
  return data?.role === "owner";
}
