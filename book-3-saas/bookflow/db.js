// BookFlow: everything that talks to Supabase and to our server functions lives here.
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, DEMO_MODE } from "./config.js";

let api;
if (DEMO_MODE) {
  api = (await import("./demo.js")).demoApi;
} else {
  const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
  const sb = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  const check = ({ data, error }) => {
    if (error) throw new Error(error.message);
    return data;
  };
  const me = async () => (await sb.auth.getUser()).data.user;

  api = {
    async getUser() {
      const u = await me();
      if (!u) return null;
      const p = check(await sb.from("profiles").select("full_name").eq("id", u.id).single());
      return { id: u.id, email: u.email, name: p.full_name };
    },
    async signUp(name, email, password, redirectTo = location.href) {
      check(await sb.auth.signUp({ email, password, options: { data: { full_name: name }, emailRedirectTo: redirectTo } }));
    },
    async logIn(email, password) { check(await sb.auth.signInWithPassword({ email, password })); },
    async logOut() { await sb.auth.signOut(); },
    async resetPassword(email) { check(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + "/app.html#reset" })); },
    async setNewPassword(password) { check(await sb.auth.updateUser({ password })); },
    onAuthChange(cb) { sb.auth.onAuthStateChange((e) => cb(e)); },

    // Studios
    async myStudios() {
      const u = await me();
      return check(await sb.from("memberships").select("role, studios(*)").eq("user_id", u.id))
        .map((m) => ({ ...m.studios, role: m.role }));
    },
    async createStudio(name, slug) { return check(await sb.rpc("create_studio", { p_name: name, p_slug: slug })); },
    async renameStudio(id, name) { check(await sb.from("studios").update({ name }).eq("id", id)); },
    async stats(studioId) { return check(await sb.rpc("studio_stats", { p_studio: studioId })); },

    // Classes (owner and staff)
    async classes(studioId, from, to) {
      const rows = check(await sb.from("classes").select("*, bookings(count)").eq("studio_id", studioId)
        .gte("starts_at", from.toISOString()).lt("starts_at", to.toISOString()).order("starts_at"));
      return rows.map((c) => ({ ...c, booked: c.bookings?.[0]?.count ?? 0 }));
    },
    async addClass(studioId, c) { check(await sb.from("classes").insert({ ...c, studio_id: studioId })); },
    async deleteClass(id) { check(await sb.from("classes").delete().eq("id", id)); },

    // Members
    async members(studioId) {
      return check(await sb.from("memberships").select("user_id, role, created_at, profiles(full_name)").eq("studio_id", studioId).order("created_at"))
        .map((m) => ({ user_id: m.user_id, role: m.role, joined: m.created_at, name: m.profiles?.full_name || "Member" }));
    },
    async setRole(studioId, userId, role) {
      check(await sb.from("memberships").update({ role }).eq("studio_id", studioId).eq("user_id", userId));
    },
    async removeMember(studioId, userId) {
      check(await sb.from("memberships").delete().eq("studio_id", studioId).eq("user_id", userId));
    },

    // Public booking page
    async publicTimetable(slug, from, to) {
      return check(await sb.rpc("public_timetable", { p_slug: slug, p_from: from.toISOString(), p_to: to.toISOString() }));
    },
    async joinStudio(slug) { return check(await sb.rpc("join_studio", { p_slug: slug })); },
    async book(classId) { check(await sb.rpc("book_class", { p_class_id: classId })); },
    async myBookingIds() {
      const u = await me();
      if (!u) return [];
      return check(await sb.from("bookings").select("id, class_id").eq("user_id", u.id));
    },
    async cancel(bookingId) { check(await sb.from("bookings").delete().eq("id", bookingId)); },

    // Server functions (Stripe, email). They need the login token to know who is asking.
    async callFunction(name, body) {
      const { data } = await sb.auth.getSession();
      const res = await fetch(`/.netlify/functions/${name}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token}` },
        body: JSON.stringify(body),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || "Something went wrong. Please try again.");
      return out;
    },
  };
}
export const db = api;
