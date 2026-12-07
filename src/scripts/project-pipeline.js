import { hasWebGL2, mountScene } from "./interactive-lab/mount.js";

const stage = document.getElementById("pipelineStage");
const canvas = document.getElementById("pipelineCanvas");
const steps = [...document.querySelectorAll("[data-pipeline-step]")];

let scene = null;
let active = -1;

// Pointing at a step, or focusing its link, lights the matching cube.
function setActive(index) {
  if (index === active) return;
  active = index;
  steps.forEach((step, i) => step.classList.toggle("is-active", i === index));
  scene?.setActive(index);
}

steps.forEach((step, index) => {
  step.addEventListener("pointerenter", () => setActive(index));
  step.addEventListener("focusin", () => setActive(index));
  step.addEventListener("focusout", () => setActive(-1));
  step.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "mouse") setActive(-1); // a tap keeps its step lit
  });
});

// The poster is enough for reduced motion and data saving, so three is not downloaded then.
const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
let requested = false;

async function loadScene() {
  if (requested || motion.matches || navigator.connection?.saveData || !hasWebGL2()) return;
  requested = true;
  try {
    scene = await mountScene(stage, canvas);
    scene.setActive(active);
  } catch (error) {
    console.warn("Project pipeline: the 3D scene could not start.", error);
  }
}

const observer = new IntersectionObserver(
  (entries) => {
    if (entries[entries.length - 1].isIntersecting) loadScene();
    if (requested) observer.disconnect();
  },
  { rootMargin: "500px 0px" },
);
observer.observe(stage);

motion.addEventListener("change", () => {
  if (requested) return;
  observer.unobserve(stage); // observing again re-reports the current position
  observer.observe(stage);
});
