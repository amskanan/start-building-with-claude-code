// Luna Yoga — small scripts for the website

// 1. Mobile menu: open and close it when the button is tapped
const toggle = document.querySelector(".menu-toggle");
const menu = document.querySelector(".menu");
if (toggle && menu) {
  toggle.addEventListener("click", () => {
    const isOpen = menu.classList.toggle("is-open");
    toggle.setAttribute("aria-expanded", isOpen);
    toggle.setAttribute("aria-label", isOpen ? "Close menu" : "Open menu");
  });
}

// 2. Timetable filter: show only the classes for the chosen level
const filters = document.querySelectorAll(".filter");
const sessions = document.querySelectorAll(".session");
filters.forEach((button) => {
  button.addEventListener("click", () => {
    const level = button.dataset.filter;
    filters.forEach((b) => b.classList.toggle("is-active", b === button));
    sessions.forEach((s) => {
      s.hidden = level !== "all" && s.dataset.level !== level;
    });
  });
});
