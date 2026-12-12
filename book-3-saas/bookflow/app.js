// BookFlow studio dashboard: sign in, create a studio, then Overview, Classes, Members, Billing, Settings.
import { db } from "./db.js";
import { DEMO_MODE } from "./config.js";

const root = document.getElementById("root");
const DAY = 864e5;
const PLANS = {
  starter: { name: "Starter", price: 29, perks: ["Up to 150 members", "Unlimited classes and bookings", "Your own booking page", "Email support"] },
  pro: { name: "Pro", price: 59, perks: ["Unlimited members", "Staff accounts for teachers", "Everything in Starter", "Priority support"] },
};
let user = null;
let studio = null;

// ---------- Helpers ----------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const time = (iso) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const day = (iso, o = { weekday: "long", day: "numeric", month: "long" }) => new Date(iso).toLocaleDateString([], o);
const startOfDay = (d = new Date()) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
function toast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg; t.classList.add("show");
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 3000);
}
async function run(btn, action, ok) {
  btn.disabled = true;
  try { await action(); if (ok) toast(ok); await render(); }
  catch (e) { toast(e.message); btn.disabled = false; }
}
const bookingLink = (s) => `${location.origin}/s/${s.slug}`;
const trialDaysLeft = (s) => Math.max(0, Math.ceil((new Date(s.trial_ends_at) - Date.now()) / DAY));

// ---------- Router ----------
async function render() {
  user = await db.getUser();
  const view = (location.hash.replace("#", "").split("?")[0]) || "overview";
  if (view === "reset") return renderNewPassword();
  if (!user) return renderAuth();
  const studios = await db.myStudios();
  studio = studios.find((s) => s.role === "owner" || s.role === "staff");
  if (!studio) return renderCreateStudio();
  const views = { overview: renderOverview, classes: renderClasses, members: renderMembers, billing: renderBilling, settings: renderSettings };
  shell(view);
  await (views[view] || renderOverview)();
  if (location.hash.includes("paid=1")) toast("Thank you! Your subscription is being activated.");
}

function shell(view) {
  const link = (v, icon, label) => `<a href="#${v}" class="${v === view ? "is-active" : ""}"><span aria-hidden="true">${icon}</span>${label}</a>`;
  const canBill = studio.role === "owner";
  root.innerHTML = `
    <div class="shell">
      <nav class="side" aria-label="Dashboard">
        <a class="logo" href="#overview"><i>B</i>BookFlow</a>
        <div class="studio"><strong>${esc(studio.name)}</strong><span class="muted">${studio.role === "owner" ? "Owner" : "Staff"}</span></div>
        ${link("overview", "&#9632;", "Overview")}${link("classes", "&#9776;", "Classes")}${link("members", "&#9786;", "Members")}
        ${canBill ? link("billing", "&#9733;", "Billing") : ""}${link("settings", "&#9881;", "Settings")}
        <div class="bottom"><span class="muted">${esc(user.email)}</span><br><button class="link" id="logout">Log out</button></div>
      </nav>
      <main class="content" id="main" tabindex="-1">${statusBanner()}<div id="view"></div></main>
    </div>`;
  document.getElementById("logout").onclick = async () => { await db.logOut(); location.hash = ""; render(); };
}

function statusBanner() {
  if (studio.status === "active") return "";
  if (studio.status === "past_due") return `<div class="banner banner--red">Your last payment didn't go through. Update your card to keep bookings open. <a class="btn btn--small" href="#billing">Fix billing</a></div>`;
  const left = trialDaysLeft(studio);
  if (studio.status === "trialing" && left > 0) return `<div class="banner"><span>Free trial: <strong>${left} ${left === 1 ? "day" : "days"} left</strong>. Choose a plan to keep bookings open.</span><a class="btn btn--small" href="#billing">Choose a plan</a></div>`;
  return `<div class="banner banner--red">Online booking is paused. Choose a plan to switch it back on. <a class="btn btn--small" href="#billing">Choose a plan</a></div>`;
}
const view = () => document.getElementById("view");

// ---------- Sign in / sign up ----------
function renderAuth(mode = "signup") {
  root.innerHTML = `
    <div class="auth-page"><div class="card">
      <a class="logo" href="index.html"><i>B</i>BookFlow</a>
      <h1 class="center h-small">${mode === "signup" ? "Start your free trial" : "Welcome back"}</h1>
      <p class="center muted">${mode === "signup" ? "14 days free. No card needed." : "Log in to your studio."}</p>
      <div class="tabs" role="tablist">
        <button role="tab" aria-selected="${mode === "signup"}" data-mode="signup">Sign up</button>
        <button role="tab" aria-selected="${mode === "login"}" data-mode="login">Log in</button>
      </div>
      <form class="form" id="auth" novalidate>
        ${mode === "signup" ? `<label>Your name<input name="name" required autocomplete="name"></label>` : ""}
        <label>Email<input type="email" name="email" required autocomplete="email"></label>
        <label>Password<input type="password" name="password" required minlength="8" autocomplete="${mode === "signup" ? "new-password" : "current-password"}"></label>
        <p class="error" id="err" hidden></p>
        <button class="btn" type="submit">${mode === "signup" ? "Create my account" : "Log in"}</button>
      </form>
      ${mode === "login" ? `<p class="center"><button class="link" id="forgot">Forgot your password?</button></p>` : ""}
    </div></div>`;
  root.querySelectorAll("[data-mode]").forEach((b) => (b.onclick = () => renderAuth(b.dataset.mode)));
  const form = document.getElementById("auth"), err = document.getElementById("err");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    if (!form.checkValidity()) { err.textContent = "Please fill in every field. Passwords need at least 8 characters."; err.hidden = false; return; }
    const btn = form.querySelector("button"); btn.disabled = true;
    try {
      if (mode === "signup") {
        await db.signUp(f.name.trim(), f.email.trim(), f.password, location.origin + "/app.html");
        if (!DEMO_MODE) { root.querySelector(".card").innerHTML = `<h2>Check your email</h2><p>We sent a confirmation link to <strong>${esc(f.email)}</strong>. Click it, then come back to set up your studio.</p>`; return; }
      } else await db.logIn(f.email.trim(), f.password);
      location.hash = "#overview"; render();
    } catch (e2) { err.textContent = e2.message; err.hidden = false; btn.disabled = false; }
  };
  const forgot = document.getElementById("forgot");
  if (forgot) forgot.onclick = async () => {
    if (!form.email.value) return toast("Type your email first.");
    await db.resetPassword(form.email.value.trim()); toast("If that email has an account, a reset link is on its way.");
  };
}

function renderNewPassword() {
  root.innerHTML = `<div class="auth-page"><form class="card form" id="pw"><h2>Choose a new password</h2>
    <label>New password<input type="password" name="password" minlength="8" required autocomplete="new-password"></label>
    <button class="btn">Save</button></form></div>`;
  document.getElementById("pw").onsubmit = async (e) => {
    e.preventDefault();
    try { await db.setNewPassword(e.target.password.value); location.hash = "#overview"; render(); } catch (x) { toast(x.message); }
  };
}

// ---------- Create a studio (onboarding) ----------
function renderCreateStudio() {
  root.innerHTML = `
    <div class="auth-page"><form class="card form" id="create">
      <a class="logo" href="index.html"><i>B</i>BookFlow</a>
      <h1 class="h-small">Set up your studio</h1>
      <p class="muted">You can change the name later.</p>
      <label>Studio name<input name="name" required minlength="2" maxlength="60" placeholder="Luna Yoga"></label>
      <label>Booking page address<input name="slug" required pattern="[a-z0-9][a-z0-9-]{2,39}" placeholder="luna-yoga">
        <span class="slug-preview" id="preview">${location.host}/s/your-studio</span></label>
      <p class="error" id="err" hidden></p>
      <button class="btn">Create my studio</button>
    </form></div>`;
  const form = document.getElementById("create");
  form.name.oninput = () => {
    form.slug.value = form.name.value.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
    form.slug.oninput();
  };
  form.slug.oninput = () => (document.getElementById("preview").textContent = `${location.host}/s/${form.slug.value || "your-studio"}`);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const err = document.getElementById("err");
    if (!form.checkValidity()) { err.textContent = "Use 3 to 40 small letters, numbers or dashes for the address."; err.hidden = false; return; }
    try {
      const id = await db.createStudio(form.name.value.trim(), form.slug.value);
      db.callFunction("welcome-email", { studioId: id }).catch(() => {}); // a missing email shouldn't block setup
      location.hash = "#overview"; render();
    } catch (x) { err.textContent = x.message; err.hidden = false; }
  };
}

// ---------- Overview ----------
async function renderOverview() {
  const s = await db.stats(studio.id);
  const upcoming = await db.classes(studio.id, new Date(), new Date(Date.now() + 2 * DAY));
  view().innerHTML = `
    <h1>Good ${new Date().getHours() < 12 ? "morning" : "afternoon"}, ${esc(user.name.split(" ")[0])}</h1>
    <p class="muted">Here's ${esc(studio.name)} this week.</p>
    <div class="stats">
      <div class="card stat"><div class="n">${s.members}</div><div class="l">Members</div></div>
      <div class="card stat"><div class="n">${s.bookings_7d}</div><div class="l">Bookings, next 7 days</div></div>
      <div class="card stat"><div class="n">${s.classes_7d}</div><div class="l">Classes, next 7 days</div></div>
      <div class="card stat"><div class="n">${s.fill_rate}%</div><div class="l">Spots filled</div></div>
    </div>
    <div class="two">
      <section class="card"><h2>Coming up</h2>
        ${upcoming.length ? upcoming.slice(0, 6).map((c) => classRow(c)).join("") : `<p class="muted">No classes in the next two days. <a href="#classes">Add some</a>.</p>`}
      </section>
      <section class="card"><h2>Your booking page</h2>
        <p class="muted">Share this link with members. They sign up and book in seconds.</p>
        <div class="share"><input readonly value="${bookingLink(studio)}" aria-label="Booking page link" id="link"><button class="btn btn--small" id="copy">Copy</button></div>
        <p><a href="${bookingLink(studio)}" target="_blank" rel="noopener">Open booking page</a></p>
      </section>
    </div>`;
  fills();
  document.getElementById("copy").onclick = async () => { await navigator.clipboard?.writeText(bookingLink(studio)); toast("Link copied."); };
}

function classRow(c, extra = "") {
  const pct = Math.round((100 * c.booked) / c.capacity);
  return `<div class="cls"><time>${time(c.starts_at)}</time>
    <div><strong>${esc(c.title)}</strong><p>${day(c.starts_at, { weekday: "short", day: "numeric", month: "short" })} · ${esc(c.teacher)} · ${esc(c.level)}</p></div>
    <span class="fill"><span data-pct="${pct}"></span></span><span>${c.booked}/${c.capacity}</span>${extra}</div>`;
}
const fills = () => document.querySelectorAll("[data-pct]").forEach((s) => (s.style.width = s.dataset.pct + "%"));

// ---------- Classes ----------
async function renderClasses() {
  const from = startOfDay();
  const list = await db.classes(studio.id, from, new Date(from.getTime() + 7 * DAY));
  const byDay = {};
  list.forEach((c) => (byDay[day(c.starts_at)] ||= []).push(c));
  view().innerHTML = `
    <h1>Classes</h1><p class="muted">The next 7 days.</p>
    <div class="two">
      <div>${Object.keys(byDay).length ? Object.entries(byDay).map(([d, cs]) => `<div class="day-head">${d}</div>` +
        cs.map((c) => classRow(c, `<button class="link" data-del="${c.id}" aria-label="Delete ${esc(c.title)}">Delete</button>`)).join("")).join("")
        : `<p class="card muted">No classes yet. Add your first one.</p>`}</div>
      <form class="card form" id="add"><h2>Add a class</h2>
        <label>Class name<input name="title" required maxlength="60" placeholder="Gentle Flow"></label>
        <div class="row-2"><label>Teacher<input name="teacher" required placeholder="Daniel"></label>
          <label>Level<select name="level"><option>All levels</option><option>Beginners</option><option>Intermediate</option><option>Advanced</option></select></label></div>
        <div class="row-2"><label>Date and time<input type="datetime-local" name="starts_at" required></label>
          <label>Spots<input type="number" name="capacity" value="12" min="1" max="200" required></label></div>
        <label><input type="checkbox" name="repeat"> Repeat weekly for 4 weeks</label>
        <button class="btn">Add class</button>
      </form>
    </div>`;
  fills();
  view().querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => {
    if (confirm("Delete this class? Its bookings will be deleted too.")) run(b, () => db.deleteClass(b.dataset.del), "Class deleted.");
  }));
  document.getElementById("add").onsubmit = (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    run(e.submitter, async () => {
      for (let w = 0; w < (f.repeat ? 4 : 1); w++) {
        await db.addClass(studio.id, { title: f.title.trim(), teacher: f.teacher.trim(), level: f.level, capacity: +f.capacity,
          starts_at: new Date(new Date(f.starts_at).getTime() + w * 7 * DAY).toISOString() });
      }
    }, f.repeat ? "4 classes added." : "Class added.");
  };
}

// ---------- Members ----------
async function renderMembers() {
  const people = await db.members(studio.id);
  const isOwner = studio.role === "owner";
  view().innerHTML = `
    <h1>Members</h1><p class="muted">${people.length} people. New members join from your booking page.</p>
    <table class="list"><thead><tr><th>Name</th><th>Role</th><th>Joined</th><th></th></tr></thead><tbody>
    ${people.map((p) => `<tr><td>${esc(p.name)}</td>
      <td>${isOwner && p.role !== "owner" ? `<select data-role="${p.user_id}" aria-label="Role for ${esc(p.name)}">
        <option value="member" ${p.role === "member" ? "selected" : ""}>Member</option>
        <option value="staff" ${p.role === "staff" ? "selected" : ""}>Staff</option></select>`
        : `<span class="pill ${p.role === "owner" ? "" : "pill--green"}">${p.role[0].toUpperCase() + p.role.slice(1)}</span>`}</td>
      <td>${day(p.joined, { day: "numeric", month: "short", year: "numeric" })}</td>
      <td>${isOwner && p.role !== "owner" ? `<button class="link" data-remove="${p.user_id}">Remove</button>` : ""}</td></tr>`).join("")}
    </tbody></table>`;
  view().querySelectorAll("[data-role]").forEach((s) => (s.onchange = () => {
    if (s.value === "staff" && studio.plan !== "pro") { toast("Staff accounts are part of the Pro plan."); s.value = "member"; return; }
    run(s, () => db.setRole(studio.id, s.dataset.role, s.value), "Role updated.");
  }));
  view().querySelectorAll("[data-remove]").forEach((b) => (b.onclick = () => {
    if (confirm("Remove this person from your studio? Their bookings stay until you cancel them.")) run(b, () => db.removeMember(studio.id, b.dataset.remove), "Removed.");
  }));
}

// ---------- Billing ----------
async function renderBilling() {
  if (studio.role !== "owner") { view().innerHTML = `<p class="card">Only the studio owner can see billing.</p>`; return; }
  const current = studio.status === "active" ? PLANS[studio.plan] : null;
  const statusPill = { active: `<span class="pill pill--green">Active</span>`, trialing: `<span class="pill pill--amber">Free trial</span>`,
    past_due: `<span class="pill pill--red">Payment failed</span>`, canceled: `<span class="pill pill--red">Cancelled</span>` }[studio.status];
  view().innerHTML = `
    <h1>Billing</h1>
    <section class="card"><h2>Your plan ${statusPill}</h2>
      <p>${current ? `<strong>${current.name}</strong>, $${current.price} a month.` : studio.status === "trialing" && trialDaysLeft(studio) > 0
        ? `Your free trial ends on <strong>${day(studio.trial_ends_at)}</strong>.` : "Choose a plan to switch online booking back on."}</p>
      ${studio.status !== "trialing" || studio.stripe_customer_id ? `<button class="btn btn--ghost" id="portal">Manage billing, cards and invoices</button>` : ""}
    </section>
    ${studio.status === "active" ? "" : `<div class="plan-cards">${Object.entries(PLANS).map(([key, p]) => `
      <section class="card ${key === "pro" ? "card--featured" : ""}"><h3>${p.name}</h3><div class="price">$${p.price} <small>/ month</small></div>
        <ul>${p.perks.map((x) => `<li>${x}</li>`).join("")}</ul>
        <button class="btn" data-plan="${key}">Choose ${p.name}</button></section>`).join("")}</div>
      <p class="muted">Secure payment by Stripe. Cancel any time from Manage billing.</p>`}`;
  view().querySelectorAll("[data-plan]").forEach((b) => (b.onclick = async () => {
    b.disabled = true;
    try { const { url } = await db.callFunction("create-checkout", { studioId: studio.id, plan: b.dataset.plan }); location.href = url; if (DEMO_MODE) render(); }
    catch (e) { toast(e.message); b.disabled = false; }
  }));
  const portal = document.getElementById("portal");
  if (portal) portal.onclick = async () => {
    try { const { url } = await db.callFunction("billing-portal", { studioId: studio.id }); location.href = url; } catch (e) { toast(e.message); }
  };
}

// ---------- Settings ----------
async function renderSettings() {
  view().innerHTML = `
    <h1>Settings</h1>
    <form class="card form" id="rename"><h2>Studio</h2>
      <label>Studio name<input name="name" value="${esc(studio.name)}" required minlength="2" maxlength="60" ${studio.role !== "owner" ? "disabled" : ""}></label>
      <p class="muted">Booking page: <a href="${bookingLink(studio)}">${esc(bookingLink(studio))}</a></p>
      ${studio.role === "owner" ? `<button class="btn">Save</button>` : ""}
    </form>`;
  document.getElementById("rename").onsubmit = (e) => {
    e.preventDefault();
    run(e.submitter, () => db.renameStudio(studio.id, e.target.name.value.trim()), "Saved.");
  };
}

window.addEventListener("hashchange", render);
db.onAuthChange((e) => { if (e === "PASSWORD_RECOVERY") location.hash = "#reset"; });
render();
