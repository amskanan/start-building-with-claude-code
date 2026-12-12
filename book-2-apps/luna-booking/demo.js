// DEMO MODE: a pretend database saved in this browser only.
// Used when config.js still has placeholder values, so you can try the app
// before connecting Supabase. Nothing here leaves your device.
const KEY = "luna-demo-v1";
const TIMES = [
  [0, "07:00", "Sunrise Flow", "Maya", "All levels"], [0, "18:30", "Gentle Flow", "Daniel", "Beginners"],
  [1, "12:15", "Lunch Break Stretch", "Sofia", "All levels"], [1, "19:00", "Vinyasa", "Maya", "Intermediate"],
  [2, "07:00", "Sunrise Flow", "Maya", "All levels"], [2, "20:00", "Yin & Moon", "Sofia", "All levels"],
  [3, "18:30", "Gentle Flow", "Daniel", "Beginners"], [3, "19:45", "Strong Vinyasa", "Daniel", "Advanced"],
  [4, "12:15", "Lunch Break Stretch", "Sofia", "All levels"], [5, "09:30", "Weekend Flow", "Maya", "All levels"],
  [5, "11:00", "Yoga for Beginners", "Daniel", "Beginners"], [6, "18:00", "Yin & Moon", "Sofia", "All levels"],
];
const NAMES = ["Hannah Reed", "Omar Haddad", "Lucia Romero", "Ben Carter", "Aiko Tanaka", "Grace Mensah",
  "Tom Walsh", "Priya Nair", "Leo Martin", "Sara Lind", "Noah Kim", "Ella Brooks"];

function monday(d = new Date()) {
  const m = new Date(d);
  m.setHours(0, 0, 0, 0);
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return m;
}

function seed() {
  const classes = [];
  const start = monday();
  for (let week = 0; week < 2; week++) {
    for (const [day, at, title, teacher, level] of TIMES) {
      const d = new Date(start);
      d.setDate(d.getDate() + week * 7 + day);
      const [h, m] = at.split(":");
      d.setHours(+h, +m);
      classes.push({ id: crypto.randomUUID(), title, teacher, level, starts_at: d.toISOString(), duration_min: 60, capacity: 12 });
    }
  }
  const bookings = [];
  classes.forEach((c, i) => {
    const n = [9, 5, 3, 12, 7, 11, 4, 6, 2, 10, 8, 12][i % 12];
    for (let k = 0; k < n; k++) bookings.push({ id: crypto.randomUUID(), class_id: c.id, user: NAMES[k] });
  });
  return { classes, bookings, user: null };
}

function load() {
  const raw = localStorage.getItem(KEY);
  if (raw) return JSON.parse(raw);
  const s = seed();
  localStorage.setItem(KEY, JSON.stringify(s));
  return s;
}
const save = (s) => localStorage.setItem(KEY, JSON.stringify(s));
const listeners = [];

export const demoApi = {
  async getUser() {
    return load().user;
  },
  async signUp(name, email) {
    const s = load();
    s.user = { id: "me", email, name, isAdmin: false };
    save(s);
    listeners.forEach((f) => f("SIGNED_IN"));
  },
  async logIn(email) {
    const s = load();
    const isAdmin = email.toLowerCase().startsWith("maya");
    s.user = { id: "me", email, name: isAdmin ? "Maya Torres" : "Hannah Reed", isAdmin };
    s.bookings = s.bookings.filter((b) => b.user !== "me");
    save(s);
    listeners.forEach((f) => f("SIGNED_IN"));
  },
  async logOut() {
    const s = load();
    s.user = null;
    save(s);
    listeners.forEach((f) => f("SIGNED_OUT"));
  },
  async resetPassword() {},
  async setNewPassword() {},
  onAuthChange(f) {
    listeners.push(f);
  },
  async classesBetween(from, to) {
    const s = load();
    return s.classes
      .filter((c) => new Date(c.starts_at) >= from && new Date(c.starts_at) < to)
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
      .map((c) => {
        const taken = s.bookings.filter((b) => b.class_id === c.id);
        const mine = taken.find((b) => b.user === "me");
        return { ...c, spots_left: c.capacity - taken.length, my_booking_id: mine ? mine.id : null };
      });
  },
  async book(classId) {
    const s = load();
    const c = s.classes.find((x) => x.id === classId);
    const taken = s.bookings.filter((b) => b.class_id === classId).length;
    if (new Date(c.starts_at) < new Date()) throw new Error("This class has already started");
    if (taken >= c.capacity) throw new Error("Sorry, this class is full");
    s.bookings.push({ id: crypto.randomUUID(), class_id: classId, user: "me" });
    save(s);
  },
  async cancel(bookingId) {
    const s = load();
    s.bookings = s.bookings.filter((b) => b.id !== bookingId);
    save(s);
  },
  async myBookings() {
    const s = load();
    return s.bookings
      .filter((b) => b.user === "me")
      .map((b) => ({ id: b.id, ...s.classes.find((c) => c.id === b.class_id) }))
      .filter((c) => new Date(c.starts_at) > new Date())
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  },
  async addClass(c) {
    const s = load();
    s.classes.push({ id: crypto.randomUUID(), ...c });
    save(s);
  },
  async deleteClass(id) {
    const s = load();
    s.classes = s.classes.filter((c) => c.id !== id);
    s.bookings = s.bookings.filter((b) => b.class_id !== id);
    save(s);
  },
  async attendees(classId) {
    const s = load();
    return s.bookings.filter((b) => b.class_id === classId)
      .map((b) => ({ booking_id: b.id, name: b.user === "me" ? s.user.name : b.user }));
  },
};
