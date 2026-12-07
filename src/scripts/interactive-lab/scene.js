import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import * as mat from "./materials.js";

const LABELS = ["DATA", "MODEL", "VALIDATION", "DECISION"];
const CUBE_X = [-8.7, -2.9, 2.9, 8.7];
const GEAR_X = [-5.8, 0, 5.8];
const CUBE_HALF = 1;
const MAX_DPR = 1.5;
const FOV = 17;
const DISTANCE = 46;
const FIT_ASPECT = 1.46; // narrower stages pull the camera back instead of cropping
const BACK_DISTANCE = 95; // constellations sit this far in front of the camera
const STILL_TIME = 2.6; // animation moment shown under prefers-reduced-motion

const GOLD = 0xf3c66b; // the site's light honey
const TEAL = 0x7fc4cf;

function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gearGeometry() {
  const teeth = 12;
  const root = 0.93;
  const tip = 1.2;
  const step = (Math.PI * 2) / teeth;
  const shape = new THREE.Shape();
  const at = (radius, angle) => [Math.cos(angle) * radius, Math.sin(angle) * radius];

  shape.moveTo(...at(root, 0));
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    shape.absarc(0, 0, root, a, a + step * 0.4, false);
    shape.lineTo(...at(tip, a + step * 0.5));
    shape.lineTo(...at(tip, a + step * 0.8));
    shape.lineTo(...at(root, a + step * 0.9));
  }
  shape.closePath();

  const bore = new THREE.Path();
  bore.absarc(0, 0, 0.5, 0, Math.PI * 2, true);
  shape.holes.push(bore);
  for (let i = 0; i < 6; i++) {
    const [x, y] = at(0.74, (i / 6) * Math.PI * 2);
    const hole = new THREE.Path();
    hole.absarc(x, y, 0.09, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  const depth = 0.34;
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geometry.translate(0, 0, -depth / 2);
  geometry.rotateY(Math.PI / 2); // turn around the X axis
  return geometry;
}

/** Ribbed socket that seats a pipe in a cube face. Axis along +Y, base at y = 0. */
function collarGeometry() {
  const profile = [
    [0.3, 0], [0.62, 0], [0.62, 0.1], [0.55, 0.14], [0.55, 0.2], [0.59, 0.23],
    [0.59, 0.32], [0.5, 0.36], [0.5, 0.42], [0.53, 0.45], [0.53, 0.53], [0.42, 0.58], [0.3, 0.58],
  ];
  return new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 40);
}

/** U-shaped path on the camera side: leaves one cube, enters the next. */
function loopCurve(fromX, toX) {
  const centre = (fromX + toX) / 2;
  const half = (toX - fromX) / 2;
  const bendZ = CUBE_HALF + 1.35;
  const points = [];
  for (let i = 0; i < 3; i++) points.push(new THREE.Vector3(fromX, 0, CUBE_HALF + i * 0.45));
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * Math.PI;
    points.push(new THREE.Vector3(centre - Math.cos(a) * half, 0, bendZ + Math.sin(a) * 2.5));
  }
  for (let i = 2; i >= 0; i--) points.push(new THREE.Vector3(toX, 0, CUBE_HALF + i * 0.45));
  return new THREE.CatmullRomCurve3(points, false, "centripetal");
}

/** A curve parallel to `curve`, shifted around the pipe by `angle` from straight up. */
function railCurve(curve, angle, radius, count) {
  const up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3();
  const points = [];
  for (let i = 0; i <= count; i++) {
    const point = curve.getPointAt(i / count);
    side.crossVectors(curve.getTangentAt(i / count), up).normalize();
    point.addScaledVector(up, Math.cos(angle) * radius);
    points.push(point.addScaledVector(side, Math.sin(angle) * radius));
  }
  return new THREE.CatmullRomCurve3(points);
}

function buildPipes(scene, time) {
  const shell = mat.glassTube(GOLD, { strength: 0.5, fill: 0.01 });
  const rail = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.58, 0.18) });
  const line = (fromX, toX) =>
    new THREE.LineCurve3(new THREE.Vector3(fromX, 0, 0), new THREE.Vector3(toX, 0, 0));

  // Listed upstream to downstream, so every packet travels from entry to exit.
  const routes = [
    [line(-75, CUBE_X[0] - CUBE_HALF), 60],
    [loopCurve(CUBE_X[0], CUBE_X[1]), 120],
    [loopCurve(CUBE_X[2], CUBE_X[3]), 120],
    [line(CUBE_X[3] + CUBE_HALF, 42), 60],
  ];

  let offset = 0;
  for (const [curve, segments] of routes) {
    const length = curve.getLength();
    scene.add(
      new THREE.Mesh(new THREE.TubeGeometry(curve, segments, 0.22, 18), mat.signalTube(length, offset, time)),
      new THREE.Mesh(new THREE.TubeGeometry(curve, segments, 0.34, 24), shell),
    );
    for (const angle of [-1.0, 1.0]) {
      const path = railCurve(curve, angle, 0.3, segments);
      scene.add(new THREE.Mesh(new THREE.TubeGeometry(path, segments, 0.032, 6), rail));
    }
    offset += length;
  }
}

function buildCubes(scene, anisotropy) {
  const outer = new RoundedBoxGeometry(2, 2, 2, 4, 0.1);
  const innerHalf = 0.64;
  const inner = new RoundedBoxGeometry(innerHalf * 2, innerHalf * 2, innerHalf * 2, 3, 0.1);
  const coreHalf = 0.44;
  const coreGeometry = new RoundedBoxGeometry(coreHalf * 2, coreHalf * 2, coreHalf * 2, 3, 0.1);

  const back = mat.glassBox(CUBE_HALF, { side: THREE.BackSide, edge: 0.4, warm: 0.4, tint: 0x4f93b0 });
  const front = mat.glassBox(CUBE_HALF, { tint: 0x66a9c4 });
  const shell = mat.glassBox(innerHalf, { tint: 0x6fb9c8, edge: 0.6, warm: 0.3 });
  const halo = mat.haloTexture();

  return CUBE_X.map((x, index) => {
    const cube = new THREE.Group();
    cube.position.x = x;

    const core = new THREE.Mesh(coreGeometry, mat.coreBox(coreHalf));
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: halo,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
      }),
    );

    const { texture, ratio } = mat.labelTexture(LABELS[index], anisotropy);
    const height = 0.82;
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(height * ratio, height),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
    );
    plate.position.set(0.1, 1.72, -0.15);
    plate.rotation.y = 0.2;
    plate.renderOrder = 2;

    cube.add(
      new THREE.Mesh(outer, back),
      core,
      glow,
      new THREE.Mesh(inner, shell),
      new THREE.Mesh(outer, front),
      plate,
    );
    scene.add(cube);
    return { core, glow, plate, phase: index * 0.9, focus: 1 };
  });
}

function buildCollars(scene) {
  const geometry = collarGeometry();
  const material = mat.metal({ base: "#05090f", body: "#33424f", light: "#b9cfdd", rim: "#4d626f" });
  const add = (x, z, axis) => {
    const collar = new THREE.Mesh(geometry, material);
    collar.position.set(x, 0, z);
    if (axis === "+x") collar.rotation.z = -Math.PI / 2;
    if (axis === "-x") collar.rotation.z = Math.PI / 2;
    if (axis === "+z") collar.rotation.x = Math.PI / 2;
    scene.add(collar);
  };
  for (const x of CUBE_X) {
    add(x + CUBE_HALF, 0, "+x");
    add(x - CUBE_HALF, 0, "-x");
    add(x, CUBE_HALF, "+z");
  }
}

function buildJoints(scene) {
  const geometry = gearGeometry();
  const ring = new THREE.TorusGeometry(0.52, 0.075, 12, 48).rotateY(Math.PI / 2);
  const gold = mat.metal({ base: "#170d03", body: "#8a6127", light: "#fff0c8", rim: "#8f6a30" });
  const teal = mat.metal({ base: "#08212b", body: "#3f7482", light: "#d9eef2", rim: "#4d8592" });
  const hot = {
    gold: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 0.8, 0.28) }),
    teal: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.26, 0.68, 0.78) }),
  };
  const glass = {
    gold: mat.glassTube(GOLD, { strength: 0.7, fill: 0.1 }),
    teal: mat.glassTube(TEAL, { strength: 0.8, fill: 0.14 }),
  };

  const sheen = {
    gold: mat.glassTube(GOLD, { strength: 0.3, fill: 0 }),
    teal: mat.glassTube(TEAL, { strength: 0.8, fill: 0.04 }),
  };

  const span = (CUBE_X[1] - CUBE_X[0] - CUBE_HALF * 2) / 2;
  const tube = new THREE.CylinderGeometry(0.4, 0.4, span, 32, 1, true).rotateZ(Math.PI / 2);
  const rod = new THREE.CylinderGeometry(0.06, 0.06, span, 10).rotateZ(Math.PI / 2);
  const band = new THREE.TorusGeometry(0.4, 0.03, 8, 40).rotateY(Math.PI / 2);

  return GEAR_X.map((x, index) => {
    const tealGear = index === 1;
    const gear = new THREE.Mesh(geometry, tealGear ? teal : gold);
    gear.position.x = x;
    gear.add(new THREE.Mesh(ring, tealGear ? hot.teal : hot.gold));
    gear.add(new THREE.Mesh(geometry, tealGear ? sheen.teal : sheen.gold));
    scene.add(gear);

    // The shaft is teal on the way into the gear and gold on the way out.
    const shaft = new THREE.Group();
    shaft.position.x = x;
    for (const [side, tone] of [[-1, "teal"], [1, "gold"]]) {
      const sleeve = new THREE.Mesh(tube, glass[tone]);
      sleeve.position.x = (side * span) / 2;
      shaft.add(sleeve);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        const bar = new THREE.Mesh(rod, hot[tone]);
        bar.position.set((side * span) / 2, Math.cos(a) * 0.2, Math.sin(a) * 0.2);
        shaft.add(bar);
      }
      for (const at of [0.5, 0.82]) {
        const hoop = new THREE.Mesh(band, hot[tone]);
        hoop.position.x = side * span * at;
        shaft.add(hoop);
      }
    }
    scene.add(shaft);
    return { gear, shaft, speed: tealGear ? -0.55 : 0.45 };
  });
}

/** Constellations and the dotted wave live in camera space; x is in units of half the view width. */
function buildSky(camera, time, dpr) {
  const rand = random(20);
  const halfHeight = BACK_DISTANCE * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const sky = new THREE.Group();
  sky.position.z = -BACK_DISTANCE;

  const positions = [];
  const sizes = [];
  const seeds = [];
  const links = [];
  // [centre x, centre y, radius x, radius y, count] in normalised screen units
  const clusters = [
    [-0.6, 0.78, 0.07, 0.18, 34], [-0.2, 0.62, 0.07, 0.24, 42], [0.2, 0.34, 0.08, 0.24, 46],
    [0.6, 0.1, 0.08, 0.2, 38], [0.84, 0.34, 0.08, 0.22, 30], [-0.9, 0.2, 0.06, 0.18, 16],
  ];
  const distance = (a, b) => Math.hypot((a[0] - b[0]) * 22, a[1] - b[1]);
  for (const [cx, cy, rx, ry, count] of clusters) {
    const points = [];
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand());
      const p = [cx + Math.cos(a) * r * rx, (cy + Math.sin(a) * r * ry) * halfHeight, 0];
      points.push(p);
      positions.push(...p);
      sizes.push(rand() > 0.86 ? 5 : 2 + rand() * 1.6);
      seeds.push(rand());
    }
    for (let i = 0; i < 11; i++) {
      const from = points[i];
      const nearest = points.filter((p) => p !== from).sort((a, b) => distance(a, from) - distance(b, from));
      links.push(...from, ...nearest[i % 2]);
    }
  }
  for (let i = 0; i < 120; i++) {
    positions.push(rand() * 2.2 - 1.1, (rand() * 1.5 - 0.4) * halfHeight, 0);
    sizes.push(1.2 + rand());
    seeds.push(rand());
  }

  const pointsGeometry = (position, size, seed) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute("aSize", new THREE.Float32BufferAttribute(size, 1));
    geometry.setAttribute("aSeed", new THREE.Float32BufferAttribute(seed, 1));
    return geometry;
  };

  const stars = new THREE.Points(
    pointsGeometry(positions, sizes, seeds),
    mat.dots(time, dpr, { color: 0x9cc7d6, opacity: 0.6 }),
  );
  const lines = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(links, 3)),
    new THREE.LineBasicMaterial({
      color: 0x4f8ba5,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  sky.add(stars, lines);

  const wavePositions = [];
  const waveSizes = [];
  const waveSeeds = [];
  for (let row = 0; row < 46; row++) {
    for (let col = 0; col < 170; col++) {
      const u = col / 169;
      const v = row / 45;
      wavePositions.push(-4 + u * 44, 3.2 + v * 8.5 - u * 3, 6 - v * 60);
      waveSizes.push(1.7);
      waveSeeds.push(Math.sin(v * Math.PI) * Math.min(1, u * 3) * 0.75);
    }
  }
  const surface = new THREE.Points(
    pointsGeometry(wavePositions, waveSizes, waveSeeds),
    mat.dots(time, dpr, { color: 0x2f93b8, wave: true, opacity: 0.3 }),
  );
  surface.position.z = -BACK_DISTANCE;

  for (const item of [stars, lines, surface]) item.frustumCulled = false;
  camera.add(sky, surface);
  return (aspect) => sky.scale.set(halfHeight * aspect, 1, 1);
}

export function createLabScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.NeutralToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1.6, 1, 260);
  const direction = new THREE.Vector3().setFromSphericalCoords(
    1,
    THREE.MathUtils.degToRad(90 - 26),
    THREE.MathUtils.degToRad(45),
  );
  const target = new THREE.Vector3(0, -0.25, 0.7);
  scene.add(camera);

  const time = { value: STILL_TIME };
  const dpr = { value: 1 };

  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat.backdrop());
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -10;
  scene.add(backdrop);

  const deck = new THREE.Mesh(
    new THREE.PlaneGeometry(180, 180).rotateX(-Math.PI / 2),
    mat.floor(CUBE_X, GEAR_X),
  );
  deck.position.y = -1.04;
  deck.renderOrder = -5;
  scene.add(deck);

  const fitSky = buildSky(camera, time, dpr);
  const cubes = buildCubes(scene, Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  const joints = buildJoints(scene);
  buildCollars(scene);
  buildPipes(scene, time);

  const composer = new EffectComposer(
    renderer,
    new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }),
  );
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.16, 0.34, 0.8);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  let running = false;
  let frame = 0;
  let last = 0;
  let sized = false;
  let active = -1;

  function animate() {
    const t = time.value;
    for (const { core, glow, plate, phase, focus } of cubes) {
      const beat = 0.5 + 0.5 * Math.sin(t * 1.9 - phase);
      core.material.uniforms.uPulse.value = (0.75 + beat * 0.45) * focus;
      core.scale.setScalar(0.97 + beat * 0.06);
      glow.material.opacity = (0.6 + beat * 0.3) * Math.min(focus, 1.1);
      glow.scale.setScalar((2.7 + beat * 0.35) * (0.8 + focus * 0.2));
      plate.material.color.setScalar(Math.min(focus, 1));
    }
    for (const { gear, shaft, speed } of joints) {
      gear.rotation.x = t * speed;
      shaft.rotation.x = t * speed;
    }
  }

  // Ease every cube towards its state: 1 is normal, the chosen cube brightens, the others dim.
  function easeFocus(amount) {
    cubes.forEach((cube, index) => {
      const goal = active < 0 ? 1 : index === active ? 1.35 : 0.32;
      cube.focus += (goal - cube.focus) * amount;
    });
  }

  function draw() {
    if (!sized) return;
    animate();
    composer.render();
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    const delta = Math.min(Math.max(now - last, 0) / 1000, 0.05);
    time.value += delta;
    last = now;
    easeFocus(1 - Math.exp(-delta * 7));
    draw();
  }

  function setRunning(next) {
    if (next === running) return;
    running = next;
    if (running) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    } else {
      cancelAnimationFrame(frame);
    }
  }

  function resize(width, height) {
    if (width < 1 || height < 1) return;
    const aspect = width / height;
    const ratio = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(ratio);
    composer.setSize(width, height);
    dpr.value = ratio * Math.min(1, Math.max(0.5, height / 650)); // smaller dots on small stages

    const closer = 1 - 0.15 * THREE.MathUtils.smoothstep(aspect, 1.8, 2.5); // fill low, wide stages
    camera.aspect = aspect;
    camera.position.copy(target).addScaledVector(direction, DISTANCE * closer * Math.max(1, FIT_ASPECT / aspect));
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    backdrop.material.uniforms.uAspect.value = aspect;
    fitSky(aspect);

    sized = true;
    draw(); // resizing clears the canvas, also while paused
  }

  function setBloom(on) {
    bloom.enabled = on;
    if (!running) draw();
  }

  /** Paints the backdrop so that it shows exactly `css` after neutral tone mapping (dark colours). */
  function setBackground(css) {
    const color = backdrop.material.uniforms.uBase.value.set(css);
    const low = Math.min(color.r, color.g, color.b);
    const lift = Math.sqrt(low / 6.25) - low; // the inverse of the operator's toe
    color.r += lift;
    color.g += lift;
    color.b += lift;
    if (!running) draw();
  }

  /** Highlights one cube; a negative index returns all four to normal. */
  function setActive(index) {
    active = index;
    if (running) return;
    easeFocus(1);
    draw();
  }

  /** Compiles shaders in parallel where supported, so the first frame does not stutter. */
  async function prepare() {
    renderer.setRenderTarget(composer.renderTarget1);
    const compiled = renderer.compileAsync(scene, camera);
    renderer.setRenderTarget(null);
    await compiled;
  }

  return { setRunning, resize, setBloom, setActive, setBackground, prepare };
}
