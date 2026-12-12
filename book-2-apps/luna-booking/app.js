// Luna Yoga app: screens and buttons.
// Data comes from db.js, so this file never talks to the database directly.
import { db } from "./db.js";
import { DEMO_MODE } from "./config.js";

const main = document.getElementById("main");
const DAY = 86400000;
let user = null;
let selectedDay = startOfDay(new Date());

// ---------- Small helpers ----------
function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
const fmtTime = (iso) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const fmtDay = (d, opts) => new Date(d).toLocaleDateString([], opts);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function toast(message) {
  const t = document.getElementById("toast");
  t.textContent = message;
  t.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove("show"), 2800);
}

async function run(button, action, success) {
  button.disabled = true;
  try {
    await action();
    if (success) toast(success);
    await render();
  } catch (e) {
    toast(e.message);
    button.disabled = false;
  }
}

// ---------- Router: the part after # in the address decides the screen ----------
async function render() {
  user = await db.getUser();
  const view = location.hash.replace("#", "") || "classes";
  document.getElementById("app-menu").hidden = !user;
  document.getElementById("tab-bar").hidden = !user;
  document.querySelectorAll(".admin-only").forEach((el) => (el.hidden = !user?.isAdmin));
  document.querySelectorAll("[data-view]").forEach((a) => a.classList.toggle("is-active", a.dataset.view === view));

  if (view === "reset") return renderNewPassword();
  if (!user) return renderAuth();
  if (view === "my") return renderMyBookings();
  if (view === "studio" && user.isAdmin) return renderStudio();
  return renderClasses();
}

// ---------- Log in and sign up ----------
function renderAuth(mode = "login") {
  main.innerHTML = `
    <section class="auth">
      <div class="hero-art"><img src="hero.svg" alt="" width="600" height="520"></div>
      <h1 class="page-title">Welcome to Luna</h1>
      <p class="page-sub">Book your classes in seconds. Your first class is free.</p>
      <div class="tabs" role="tablist">
        <button role="tab" aria-selected="${mode === "login"}" data-mode="login">Log in</button>
        <button role="tab" aria-selected="${mode === "signup"}" data-mode="signup">Sign up</button>
      </div>
      <form class="form" id="auth-form" novalidate>
        ${mode === "signup" ? `<label>Your name<input name="name" required autocomplete="name"></label>` : ""}
        <label>Email<input type="email" name="email" required autocomplete="email"></label>
        <label>Password<input type="password" name="password" required minlength="8"
          autocomplete="${mode === "signup" ? "new-password" : "current-password"}"></label>
        <p class="error" id="auth-error" hidden></p>
        <button class="btn" type="submit">${mode === "signup" ? "Create my account" : "Log in"}</button>
      </form>
      ${mode === "login" ? `<a href="#" class="small-link" id="forgot">Forgot your password?</a>` : ""}
      <a href="privacy.html" class="small-link">How we use your data</a>
    </section>`;

  main.querySelectorAll("[data-mode]").forEach((b) => (b.onclick = () => renderAuth(b.dataset.mode)));
  const form = document.getElementById("auth-form");
  const err = document.getElementById("auth-error");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    err.hidden = true;
    if (!form.checkValidity()) {
      err.textContent = "Please fill in every field. Passwords need at least 8 characters.";
      err.hidden = false;
      return;
    }
    const button = form.querySelector("button");
    button.disabled = true;
    try {
      if (mode === "signup") {
        await db.signUp(f.name.trim(), f.email.trim(), f.password);
        if (!DEMO_MODE) {
          main.innerHTML = `<section class="auth empty"><h2>Check your email</h2>
            <p>We sent a link to <strong>${esc(f.email)}</strong>. Click it to confirm your account, then come back and log in.</p></section>`;
          return;
        }
      } else {
        await db.logIn(f.email.trim(), f.password);
      }
      location.hash = "#classes";
      await render();
    } catch (e2) {
      err.textContent = e2.message;
      err.hidden = false;
      button.disabled = false;
    }
  };
  const forgot = document.getElementById("forgot");
  if (forgot) forgot.onclick = async (e) => {
    e.preventDefault();
    const email = form.email.value.trim();
    if (!email) return toast("Type your email first, then tap this link again.");
    await db.resetPassword(email);
    toast("If that email has an account, a reset link is on its way.");
  };
}

function renderNewPassword() {
  main.innerHTML = `
    <section class="auth">
      <h1 class="page-title">Choose a new password</h1>
      <form class="form" id="pw-form">
        <label>New password<input type="password" name="password" required minlength="8" autocomplete="new-password"></label>
        <button class="btn" type="submit">Save my new password</button>
      </form>
    </section>`;
  document.getElementById("pw-form").onsubmit = (e) => {
    e.preventDefault();
    run(e.submitter, () => db.setNewPassword(e.target.password.value), "Password saved. You're logged in.").then(() => (location.hash = "#classes"));
  };
}

// ---------- Classes: pick a day, see classes, book ----------
async function renderClasses() {
  const today = startOfDay(new Date());
  const days = Array.from({ length: 7 }, (_, i) => new Date(today.getTime() + i * DAY));
  const classes = await db.classesBetween(selectedDay, new Date(selectedDay.getTime() + DAY));
  const firstName = (user.name || "").split(" ")[0];

  main.innerHTML = `
    ${installBanner()}
    <h1 class="page-title">Hello${firstName ? ", " + esc(firstName) : ""}</h1>
    <p class="page-sub">Pick a day and book your spot.</p>
    <div class="days" role="tablist" aria-label="Choose a day">
      ${days.map((d) => `
        <button class="day-btn ${d.getTime() === selectedDay.getTime() ? "is-active" : ""}" data-day="${d.getTime()}" role="tab"
          aria-selected="${d.getTime() === selectedDay.getTime()}">
          <small>${d.getTime() === today.getTime() ? "Today" : fmtDay(d, { weekday: "short" })}</small>
          <strong>${d.getDate()}</strong>
        </button>`).join("")}
    </div>
    <div class="class-list">
      ${classes.length ? classes.map(classCard).join("") : `<p class="empty">No classes on this day. Try another day.</p>`}
    </div>`;
  main.querySelectorAll("[data-pct]").forEach((s) => (s.style.width = s.dataset.pct + "%"));

  main.querySelectorAll("[data-day]").forEach((b) => (b.onclick = () => {
    selectedDay = new Date(+b.dataset.day);
    renderClasses();
  }));
  main.querySelectorAll("[data-book]").forEach((b) => (b.onclick = () => run(b, () => db.book(b.dataset.book), "Booked! See you on the mat.")));
  main.querySelectorAll("[data-cancel]").forEach((b) => (b.onclick = () => {
    if (confirmCancel()) run(b, () => db.cancel(b.dataset.cancel), "Booking cancelled.");
  }));
  wireInstall();
}

function classCard(c) {
  const started = new Date(c.starts_at) < new Date();
  const full = c.spots_left <= 0;
  const pct = Math.round(((c.capacity - c.spots_left) / c.capacity) * 100);
  let button;
  if (c.my_booking_id) button = `<button class="btn btn--booked" data-cancel="${c.my_booking_id}" aria-label="Booked. Tap to cancel ${esc(c.title)}">Booked &#10003;</button>`;
  else if (started) button = `<button class="btn btn--ghost" disabled>Started</button>`;
  else if (full) button = `<button class="btn btn--ghost" disabled>Full</button>`;
  else button = `<button class="btn" data-book="${c.id}">Book</button>`;
  return `
    <article class="class-card">
      <time datetime="${c.starts_at}">${fmtTime(c.starts_at)}<small>${c.duration_min} min</small></time>
      <div>
        <h3>${esc(c.title)}</h3>
        <p>with ${esc(c.teacher)} · ${esc(c.level)}</p>
        <div class="spots"><span class="bar ${c.spots_left <= 2 ? "low" : ""}"><span data-pct="${pct}"></span></span>
          ${full ? "Full" : c.spots_left === 1 ? "1 spot left" : c.spots_left + " spots left"}</div>
      </div>
      ${button}
    </article>`;
}

function confirmCancel() {
  return window.confirm("Cancel this booking? Your spot will go to someone else.");
}

// ---------- My bookings ----------
async function renderMyBookings() {
  const list = await db.myBookings();
  main.innerHTML = `
    <h1 class="page-title">My bookings</h1>
    <p class="page-sub">${list.length ? `You have ${list.length} upcoming ${list.length === 1 ? "class" : "classes"}.` : "Nothing booked yet."}</p>
    <div class="class-list">
      ${list.length ? list.map((c) => `
        <article class="class-card">
          <time datetime="${c.starts_at}">${fmtTime(c.starts_at)}<small>${fmtDay(c.starts_at, { weekday: "short", day: "numeric", month: "short" })}</small></time>
          <div><h3>${esc(c.title)}</h3><p>with ${esc(c.teacher)} · ${esc(c.level)}</p></div>
          <div class="booking-actions">
            <button class="btn btn--ghost btn--small" data-ics="${c.id}">Add to calendar</button>
            <button class="link-button" data-cancel="${c.id}">Cancel booking</button>
          </div>
        </article>`).join("") : `<p class="empty">Find a class you like on the <a href="#classes">Classes</a> page.</p>`}
    </div>
    <p class="account-links"><a href="privacy.html">Privacy</a> ·
      <a href="mailto:hello@lunayoga.example?subject=Please%20delete%20my%20account&body=Please%20delete%20my%20Luna%20account%20and%20bookings.%20My%20email%3A%20${encodeURIComponent(user.email)}">Delete my account</a></p>`;
  main.querySelectorAll("[data-cancel]").forEach((b) => (b.onclick = () => {
    if (confirmCancel()) run(b, () => db.cancel(b.dataset.cancel), "Booking cancelled.");
  }));
  main.querySelectorAll("[data-ics]").forEach((b) => (b.onclick = () => downloadIcs(list.find((c) => c.id === b.dataset.ics))));
}

// A calendar file: opens in Google Calendar, Apple Calendar or Outlook, with a reminder
function downloadIcs(c) {
  const stamp = (d) => new Date(d).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const end = new Date(new Date(c.starts_at).getTime() + c.duration_min * 60000);
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Luna Yoga//Booking//EN", "BEGIN:VEVENT",
    `UID:${c.id}@lunayoga`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(c.starts_at)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${c.title} at Luna Yoga`, `DESCRIPTION:with ${c.teacher}. Bring water. Mats are provided.`,
    "LOCATION:Luna Yoga\\, 12 Harbour Lane\\, Brightwater",
    "BEGIN:VALARM", "TRIGGER:-PT2H", "ACTION:DISPLAY", "DESCRIPTION:Yoga in 2 hours", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  a.download = "luna-yoga-class.ics";
  a.click();
}

// ---------- Studio: admin screen ----------
async function renderStudio() {
  const from = startOfDay(new Date());
  const classes = await db.classesBetween(from, new Date(from.getTime() + 2 * DAY));
  const withPeople = await Promise.all(classes.map(async (c) => ({ ...c, people: await db.attendees(c.id) })));

  main.innerHTML = `
    <h1 class="page-title">Studio</h1>
    <p class="page-sub">Today and tomorrow, and new classes.
      <button class="btn btn--ghost btn--small" id="copy-week">Copy last week</button></p>
    <div class="studio-grid">
      <div class="class-list">
        ${withPeople.length ? withPeople.map((c) => `
          <article class="admin-class">
            <header><h3>${fmtDay(c.starts_at, { weekday: "short" })} ${fmtTime(c.starts_at)} · ${esc(c.title)}</h3>
              <span class="count">${c.people.length} / ${c.capacity}</span></header>
            <p class="page-sub tight">with ${esc(c.teacher)}</p>
            ${c.people.length ? `<ul class="attendees">${c.people.map((p) => `<li>${esc(p.name)}</li>`).join("")}</ul>` : `<p>No bookings yet.</p>`}
            <button class="link-button" data-delete="${c.id}">Delete this class</button>
          </article>`).join("") : `<p class="empty">No classes today or tomorrow.</p>`}
      </div>
      <form class="card form" id="add-class">
        <h2 class="h2-small mt-0">Add a class</h2>
        <label>Class name<input name="title" required placeholder="Gentle Flow"></label>
        <div class="form-row">
          <label>Teacher<input name="teacher" required placeholder="Daniel"></label>
          <label>Level<select name="level"><option>All levels</option><option>Beginners</option><option>Intermediate</option><option>Advanced</option></select></label>
        </div>
        <div class="form-row">
          <label>Date and time<input type="datetime-local" name="starts_at" required></label>
          <label>Spots<input type="number" name="capacity" value="12" min="1" max="100" required></label>
        </div>
        <button class="btn" type="submit">Add class</button>
      </form>
    </div>`;

  main.querySelectorAll("[data-delete]").forEach((b) => (b.onclick = () => {
    if (window.confirm("Delete this class and all its bookings?")) run(b, () => db.deleteClass(b.dataset.delete), "Class deleted.");
  }));
  document.getElementById("copy-week").onclick = (e) => {
    if (!window.confirm("Copy every class from the last 7 days into the same days and times next week?")) return;
    run(e.target, async () => {
      const now = new Date();
      const last = await db.classesBetween(new Date(now.getTime() - 7 * DAY), now);
      const next = await db.classesBetween(new Date(now.getTime() + DAY * 0), new Date(now.getTime() + 8 * DAY));
      let added = 0;
      for (const c of last) {
        const when = new Date(new Date(c.starts_at).getTime() + 7 * DAY).toISOString();
        if (next.some((n) => n.starts_at === when && n.title === c.title)) continue; // already there
        await db.addClass({ title: c.title, teacher: c.teacher, level: c.level, starts_at: when, duration_min: c.duration_min, capacity: c.capacity });
        added++;
      }
      toast(added ? `${added} classes added for next week.` : "Next week already has these classes.");
    });
  };
  document.getElementById("add-class").onsubmit = (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    run(e.submitter, () => db.addClass({
      title: f.title.trim(), teacher: f.teacher.trim(), level: f.level,
      starts_at: new Date(f.starts_at).toISOString(), duration_min: 60, capacity: +f.capacity,
    }), "Class added.");
  };
}

// ---------- Install the app on a phone ----------
let installEvent = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installEvent = e;
});
function installBanner() {
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  if (standalone || localStorage.getItem("hide-install")) return "";
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return `<div class="install" id="install">
    <p>${ios ? "Add Luna to your Home Screen: tap Share, then <strong>Add to Home Screen</strong>." : "Install the Luna app for one-tap booking."}</p>
    ${ios ? "" : `<button class="btn btn--small" id="install-btn">Install</button>`}
    <button class="link-button" id="install-hide" aria-label="Hide this message">&#10005;</button></div>`;
}
function wireInstall() {
  const btn = document.getElementById("install-btn");
  if (btn) btn.onclick = async () => {
    if (!installEvent) return toast("Open your browser menu and choose Install app or Add to Home Screen.");
    installEvent.prompt();
    installEvent = null;
  };
  const hide = document.getElementById("install-hide");
  if (hide) hide.onclick = () => {
    localStorage.setItem("hide-install", "1");
    document.getElementById("install").remove();
  };
}

// ---------- Start ----------
document.getElementById("logout").onclick = async () => {
  await db.logOut();
  location.hash = "";
  render();
};
document.getElementById("demo-banner").hidden = !DEMO_MODE;
window.addEventListener("hashchange", render);
db.onAuthChange((event) => {
  if (event === "PASSWORD_RECOVERY") location.hash = "#reset";
});
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
render();
