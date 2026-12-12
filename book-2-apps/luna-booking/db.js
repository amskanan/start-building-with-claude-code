// Luna Yoga app: everything that talks to the database lives in this file.
// The rest of the app only calls the functions exported at the bottom.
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

  api = {
    async getUser() {
      const { data } = await sb.auth.getUser();
      if (!data.user) return null;
      const profile = check(await sb.from("profiles").select("full_name, role").eq("id", data.user.id).single());
      return { id: data.user.id, email: data.user.email, name: profile.full_name, isAdmin: profile.role === "admin" };
    },
    async signUp(name, email, password) {
      check(await sb.auth.signUp({
        email, password,
        options: { data: { full_name: name }, emailRedirectTo: location.origin },
      }));
    },
    async logIn(email, password) {
      check(await sb.auth.signInWithPassword({ email, password }));
    },
    async logOut() {
      await sb.auth.signOut();
    },
    async resetPassword(email) {
      check(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + "/#reset" }));
    },
    async setNewPassword(password) {
      check(await sb.auth.updateUser({ password }));
    },
    onAuthChange(callback) {
      sb.auth.onAuthStateChange((event) => callback(event));
    },
    async classesBetween(from, to) {
      const classes = check(await sb.from("classes").select("*")
        .gte("starts_at", from.toISOString()).lt("starts_at", to.toISOString()).order("starts_at"));
      const spots = check(await sb.from("class_spots").select("*").in("class_id", classes.map((c) => c.id)));
      const { data: u } = await sb.auth.getUser();
      const mine = check(await sb.from("bookings").select("id, class_id")
        .eq("user_id", u.user.id).in("class_id", classes.map((c) => c.id)));
      return classes.map((c) => ({
        ...c,
        spots_left: spots.find((s) => s.class_id === c.id)?.spots_left ?? c.capacity,
        my_booking_id: mine.find((b) => b.class_id === c.id)?.id ?? null,
      }));
    },
    async book(classId) {
      check(await sb.rpc("book_class", { p_class_id: classId }));
    },
    async cancel(bookingId) {
      check(await sb.from("bookings").delete().eq("id", bookingId));
    },
    async myBookings() {
      const { data: u } = await sb.auth.getUser();
      return check(await sb.from("bookings").select("id, classes(*)").eq("user_id", u.user.id))
        .map((b) => ({ id: b.id, ...b.classes }))
        .filter((c) => new Date(c.starts_at) > new Date())
        .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    },
    async addClass(c) {
      check(await sb.from("classes").insert(c));
    },
    async deleteClass(id) {
      check(await sb.from("classes").delete().eq("id", id));
    },
    async attendees(classId) {
      return check(await sb.from("bookings").select("id, profiles(full_name)").eq("class_id", classId))
        .map((b) => ({ booking_id: b.id, name: b.profiles?.full_name || "Member" }));
    },
  };
}

export const db = api;
