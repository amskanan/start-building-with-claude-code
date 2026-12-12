// A studio's public booking page: /s/studio-address
// Anyone can see the timetable. To book, members log in or sign up, and join the studio automatically.
import { db } from "./db.js";

const main = document.getElementById("main");
const DAY = 864e5;
const slug = (location.pathname.match(/\/s\/([a-z0-9-]+)/) || [])[1] || new URLSearchParams(location.search).get("s") || "luna-yoga";
let selected = startOfDay();
let user = null;
let pendingClass = null;

function startOfDay(d = new Date()) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const time = (iso) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
function toast(m) { const t = document.getElementById("toast"); t.textContent = m; t.classList.add("show"); setTimeout(() => t.classList.remove("show"), 3000); }

async function render() {
  user = await db.getUser();
  const today = startOfDay();
  const classes = await db.publicTimetable(slug, selected, new Date(selected.getTime() + DAY));
  const week = await db.publicTimetable(slug, today, new Date(today.getTime() + 7 * DAY));
  const name = classes[0]?.studio_name || week[0]?.studio_name;
  if (!name) {
    document.getElementById("studio-name").textContent = "Studio not found";
    main.innerHTML = `<p class="card">Check the address, or ask the studio for its booking link.</p>`;
    return;
  }
  document.title = `Book a class | ${name}`;
  document.getElementById("studio-name").textContent = name;
  document.getElementById("who").innerHTML = user ? `Logged in as ${esc(user.name || user.email)} · <button class="link link--light" id="out">Log out</button>` : "";
  const out = document.getElementById("out");
  if (out) out.onclick = async () => { await db.logOut(); render(); };
  const mine = user ? await db.myBookingIds() : [];
  const days = Array.from({ length: 7 }, (_, i) => new Date(today.getTime() + i * DAY));

  main.innerHTML = `
    <div class="card">
      <div class="days" role="tablist" aria-label="Choose a day">${days.map((d) => `
        <button data-day="${+d}" class="${+d === +selected ? "is-active" : ""}" aria-selected="${+d === +selected}">
          <small>${+d === +today ? "Today" : d.toLocaleDateString([], { weekday: "short" })}</small><strong>${d.getDate()}</strong></button>`).join("")}</div>
      ${classes.length ? classes.map((c) => {
        const booking = mine.find((b) => b.class_id === c.class_id);
        const started = new Date(c.starts_at) < new Date();
        const btn = booking ? `<button class="btn btn--ghost btn--small" data-cancel="${booking.id}">Booked &#10003;</button>`
          : started ? `<button class="btn btn--small" disabled>Started</button>`
          : c.spots_left <= 0 ? `<button class="btn btn--small" disabled>Full</button>`
          : `<button class="btn btn--small" data-book="${c.class_id}">Book</button>`;
        return `<div class="cls"><time>${time(c.starts_at)}</time>
          <div><strong>${esc(c.title)}</strong><p>${esc(c.teacher)} · ${esc(c.level)} · ${c.duration_min} min</p></div>
          <span class="muted">${c.spots_left <= 0 ? "Full" : c.spots_left + " left"}</span>${btn}</div>`;
      }).join("") : `<p class="muted">No classes on this day.</p>`}
    </div>
    <div id="login-box"></div>`;

  main.querySelectorAll("[data-day]").forEach((b) => (b.onclick = () => { selected = new Date(+b.dataset.day); render(); }));
  main.querySelectorAll("[data-book]").forEach((b) => (b.onclick = () => book(b.dataset.book, b)));
  main.querySelectorAll("[data-cancel]").forEach((b) => (b.onclick = async () => {
    if (!confirm("Cancel this booking?")) return;
    await db.cancel(b.dataset.cancel); toast("Booking cancelled."); render();
  }));
}

async function book(classId, btn) {
  if (!user) { pendingClass = classId; return showLogin(); }
  btn.disabled = true;
  try {
    await db.joinStudio(slug);     // first booking? join the studio as a member
    await db.book(classId);
    toast("Booked! See you there.");
    render();
  } catch (e) { toast(e.message); btn.disabled = false; }
}

function showLogin(mode = "signup") {
  const box = document.getElementById("login-box");
  box.innerHTML = `<form class="card form" id="auth">
    <h2>${mode === "signup" ? "Create your account to book" : "Log in to book"}</h2>
    ${mode === "signup" ? `<label>Your name<input name="name" required autocomplete="name"></label>` : ""}
    <label>Email<input type="email" name="email" required autocomplete="email"></label>
    <label>Password<input type="password" name="password" required minlength="8"></label>
    <button class="btn">${mode === "signup" ? "Sign up and book" : "Log in and book"}</button>
    <button type="button" class="link" id="switch">${mode === "signup" ? "I already have an account" : "I'm new here"}</button>
  </form>`;
  box.scrollIntoView({ behavior: "smooth" });
  document.getElementById("switch").onclick = () => showLogin(mode === "signup" ? "login" : "signup");
  document.getElementById("auth").onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    try {
      if (mode === "signup") await db.signUp(f.name.trim(), f.email.trim(), f.password, location.href);
      else await db.logIn(f.email.trim(), f.password);
      user = await db.getUser();
      if (!user) { box.innerHTML = `<p class="card">Check your email to confirm your account, then come back to this page to book.</p>`; return; }
      if (pendingClass) await book(pendingClass, e.submitter); else render();
    } catch (x) { toast(x.message); }
  };
}

render();
