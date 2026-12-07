// Probe on a throwaway canvas first, so browsers without WebGL 2 never download three.
export function hasWebGL2() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/** Starts the scene in `stage` and pauses it off screen, in hidden tabs and for reduced motion. */
export async function mountScene(stage, canvas) {
  const { createLabScene } = await import("./scene.js");
  const scene = createLabScene(canvas);
  await scene.prepare();

  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let onScreen = false; // the observer reports the real value right after observe()
  const sync = () => {
    scene.setRunning(onScreen && !document.hidden && !motion.matches);
  };

  const paint = () => scene.setBackground(getComputedStyle(stage).backgroundColor);
  paint();
  document.addEventListener("themechange", paint);

  scene.resize(stage.clientWidth, stage.clientHeight);

  new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1].isIntersecting;
    sync();
  }).observe(stage);

  new ResizeObserver(([entry]) => {
    scene.resize(entry.contentRect.width, entry.contentRect.height);
  }).observe(stage);

  document.addEventListener("visibilitychange", sync);
  motion.addEventListener("change", sync);

  stage.dataset.state = "ready";
  return scene;
}
