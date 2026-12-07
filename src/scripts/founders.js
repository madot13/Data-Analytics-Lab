// Founders: one card is open at a time; it shows the face and a hologram with name and role.
const cards = [...document.querySelectorAll(".leader")];
const tabs = cards.map((card) => card.querySelector(".leader-tab"));
const row = document.querySelector(".leader-row");

function openCard(index) {
  cards.forEach((card, i) => {
    card.classList.toggle("is-open", i === index);
    tabs[i].setAttribute("aria-expanded", String(i === index));
  });
}

tabs.forEach((tab, index) => {
  tab.addEventListener("click", () => openCard(index));
  tab.addEventListener("keydown", (event) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    tabs[(index + step + tabs.length) % tabs.length].focus();
  });
});

// The projection leans slightly towards the mouse.
if (window.matchMedia("(prefers-reduced-motion: no-preference) and (hover: hover)").matches) {
  for (const card of cards) {
    const holo = card.querySelector(".leader-holo");
    const plate = card.querySelector(".leader-card");
    holo.addEventListener("pointermove", (event) => {
      const box = holo.getBoundingClientRect();
      plate.style.setProperty("--tilt-x", ((event.clientX - box.left) / box.width - 0.5).toFixed(3));
      plate.style.setProperty("--tilt-y", ((event.clientY - box.top) / box.height - 0.5).toFixed(3));
    });
    holo.addEventListener("pointerleave", () => {
      plate.style.removeProperty("--tilt-x");
      plate.style.removeProperty("--tilt-y");
    });
  }
}

// The first card opens when the block comes into view, so the projection is actually seen.
// Kept in a variable: an observer nothing refers to can be garbage-collected before it fires.
const reveal = new IntersectionObserver(
  (entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    reveal.disconnect();
    if (!cards.some((card) => card.classList.contains("is-open"))) openCard(0);
  },
  { threshold: 0.35 },
);
if (row && cards.length > 0) reveal.observe(row);
