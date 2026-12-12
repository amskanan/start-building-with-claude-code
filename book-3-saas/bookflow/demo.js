// DEMO MODE: a pretend BookFlow, saved in this browser only, for trying the app
// before you connect Supabase and Stripe. Nothing leaves your device.
const KEY = "bookflow-demo-v1";
const NAMES = ["Hannah Reed", "Omar Haddad", "Lucia Romero", "Ben Carter", "Aiko Tanaka", "Grace Mensah", "Tom Walsh",
  "Priya Nair", "Leo Martin", "Sara Lind", "Noah Kim", "Ella Brooks", "Mateo Silva", "Amira Khan", "Jonas Berg",
  "Chloe Dubois", "Kwame Asante", "Isla Murphy", "Ravi Patel", "Nina Novak", "Sam Ortiz", "Mia Rossi", "Yusuf Ali"];
const TT = [[0, "07:00", "Sunrise Flow", "Maya", "All levels"], [0, "18:30", "Gentle Flow", "Daniel", "Beginners"],
  [1, "12:15", "Lunch Break Stretch", "Sofia", "All levels"], [1, "19:00", "Vinyasa", "Maya", "Intermediate"],
  [2, "07:00", "Sunrise Flow", "Maya", "All levels"], [2, "20:00", "Yin & Moon", "Sofia", "All levels"],
  [3, "18:30", "Gentle Flow", "Daniel", "Beginners"], [3, "19:45", "Strong Vinyasa", "Daniel", "Advanced"],
  [4, "12:15", "Lunch Break Stretch", "Sofia", "All levels"], [5, "09:30", "Weekend Flow", "Maya", "All levels"],
  [5, "11:00", "Yoga for Beginners", "Daniel", "Beginners"], [6, "18:00", "Yin & Moon", "Sofia", "All levels"]];
const uid = () => crypto.randomUUID();

function seed() {
  const studio = { id: uid(), name: "Luna Yoga", slug: "luna-yoga", plan: "trial", status: "trialing",
    trial_ends_at: new Date(Date.now() + 9 * 864e5).toISOString() };
  const people = NAMES.map((n, i) => ({ user_id: "u" + i, name: n, role: i === 1 ? "staff" : "member",
    joined: new Date(Date.now() - (60 - i * 2) * 864e5).toISOString() }));
  const monday = new Date(); monday.setHours(0, 0, 0, 0); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const classes = [];
  for (let w = 0; w < 2; w++) for (const [d, t, title, teacher, level] of TT) {
    const s = new Date(monday); s.setDate(s.getDate() + w * 7 + d); const [h, m] = t.split(":"); s.setHours(+h, +m);
    classes.push({ id: uid(), studio_id: studio.id, title, teacher, level, starts_at: s.toISOString(), duration_min: 60, capacity: 12 });
  }
  const bookings = [];
  classes.forEach((c, i) => { for (let k = 0; k < [9, 5, 3, 12, 7, 11, 4, 6, 2, 10, 8, 12][i % 12]; k++) bookings.push({ id: uid(), class_id: c.id, user_id: "u" + k }); });
  return { user: null, studio: null, seedStudio: studio, people, classes, bookings };
}
const load = () => JSON.parse(localStorage.getItem(KEY) || "null") || (() => { const s = seed(); save(s); return s; })();
const save = (s) => localStorage.setItem(KEY, JSON.stringify(s));
const listeners = [];

export const demoApi = {
  async getUser() { return load().user; },
  async signUp(name, email) { const s = load(); s.user = { id: "me", email, name }; save(s); },
  async logIn(email) {
    const s = load();
    const owner = email.toLowerCase().startsWith("maya");
    s.user = { id: "me", email, name: owner ? "Maya Torres" : "Hannah Reed" };
    if (owner) s.studio = s.seedStudio;
    save(s);
  },
  async logOut() { const s = load(); s.user = null; save(s); },
  async resetPassword() {}, async setNewPassword() {}, onAuthChange(f) { listeners.push(f); },
  async myStudios() { const s = load(); return s.studio && s.user?.email.startsWith("maya") ? [{ ...s.studio, role: "owner" }] : []; },
  async createStudio(name, slug) { const s = load(); s.studio = { ...s.seedStudio, name, slug }; save(s); return s.studio.id; },
  async renameStudio(id, name) { const s = load(); s.studio.name = name; save(s); },
  async stats() {
    const s = load(); const now = Date.now(), wk = now + 7 * 864e5;
    const up = s.classes.filter((c) => +new Date(c.starts_at) > now && +new Date(c.starts_at) < wk);
    const booked = s.bookings.filter((b) => up.some((c) => c.id === b.class_id)).length;
    const cap = up.reduce((a, c) => a + c.capacity, 0);
    return { members: s.people.filter((p) => p.role === "member").length, bookings_7d: booked, classes_7d: up.length, fill_rate: cap ? Math.round((100 * booked) / cap) : 0 };
  },
  async classes(studioId, from, to) {
    const s = load();
    return s.classes.filter((c) => new Date(c.starts_at) >= from && new Date(c.starts_at) < to)
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
      .map((c) => ({ ...c, booked: s.bookings.filter((b) => b.class_id === c.id).length }));
  },
  async addClass(studioId, c) { const s = load(); s.classes.push({ id: uid(), studio_id: studioId, duration_min: 60, ...c }); save(s); },
  async deleteClass(id) { const s = load(); s.classes = s.classes.filter((c) => c.id !== id); save(s); },
  async members() { const s = load(); return [{ user_id: "me", name: "Maya Torres", role: "owner", joined: new Date(Date.now() - 70 * 864e5).toISOString() }, ...s.people]; },
  async setRole(studioId, userId, role) { const s = load(); s.people.find((p) => p.user_id === userId).role = role; save(s); },
  async removeMember(studioId, userId) { const s = load(); s.people = s.people.filter((p) => p.user_id !== userId); save(s); },
  async publicTimetable(slug, from, to) {
    const s = load();
    return s.classes.filter((c) => new Date(c.starts_at) >= from && new Date(c.starts_at) < to)
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
      .map((c) => ({ studio_name: s.seedStudio.name, class_id: c.id, title: c.title, teacher: c.teacher, level: c.level,
        starts_at: c.starts_at, duration_min: c.duration_min, spots_left: c.capacity - s.bookings.filter((b) => b.class_id === c.id).length }));
  },
  async joinStudio() {},
  async book(classId) {
    const s = load(); const c = s.classes.find((x) => x.id === classId);
    if (s.bookings.filter((b) => b.class_id === classId).length >= c.capacity) throw new Error("Sorry, this class is full");
    s.bookings.push({ id: uid(), class_id: classId, user_id: "me" }); save(s);
  },
  async myBookingIds() { return load().bookings.filter((b) => b.user_id === "me"); },
  async cancel(id) { const s = load(); s.bookings = s.bookings.filter((b) => b.id !== id); save(s); },
  async callFunction(name, body) {
    if (name === "create-checkout") {
      const s = load(); s.studio.plan = body.plan; s.studio.status = "active"; s.seedStudio = s.studio; save(s);
      return { url: "app.html#billing" };
    }
    if (name === "billing-portal") throw new Error("Demo mode: the Stripe billing portal opens here once Stripe is connected.");
    return { ok: true };
  },
};
