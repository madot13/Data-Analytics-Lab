import { hasWebGL2, mountScene } from "./mount.js";

const stage = document.getElementById("labStage");
const canvas = document.getElementById("labCanvas");
const toggle = document.getElementById("bloomToggle");
const notice = document.getElementById("labNotice");

function showFallback() {
  stage.dataset.state = "unsupported";
  toggle.hidden = true;
  notice.hidden = false;
}

async function start() {
  if (!hasWebGL2()) {
    showFallback();
    return;
  }

  try {
    const scene = await mountScene(stage, canvas);
    toggle.hidden = false;
    toggle.addEventListener("click", () => {
      const on = toggle.getAttribute("aria-pressed") !== "true";
      toggle.setAttribute("aria-pressed", String(on));
      scene.setBloom(on);
    });
  } catch (error) {
    console.warn("Interactive Lab: the 3D scene could not start.", error);
    showFallback();
  }
}

start();
