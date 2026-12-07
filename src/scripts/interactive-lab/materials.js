import * as THREE from "three";

// Shaders write linear HDR values; tone mapping and sRGB happen in OutputPass.

const VIEW_VERTEX = /* glsl */ `
  varying vec3 vPos;
  varying vec3 vNormalV;
  varying vec3 vViewV;
  varying vec2 vUv;
  void main() {
    vPos = position;
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormalV = normalize(normalMatrix * normal);
    vViewV = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

// "mid" is the second largest |coordinate| of a box: close to 1 only near the edges.
const BOX_EDGE = /* glsl */ `
  float boxMid(vec3 p, float h) {
    vec3 q = abs(p) / h;
    float hi = max(q.x, max(q.y, q.z));
    float lo = min(q.x, min(q.y, q.z));
    return q.x + q.y + q.z - hi - lo;
  }
`;

export function glassBox(half, options = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: options.side ?? THREE.FrontSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uHalf: { value: half },
      uTint: { value: new THREE.Color(options.tint ?? 0x4fb4d8) },
      uEdge: { value: options.edge ?? 1 },
      uWarm: { value: options.warm ?? 1 },
    },
    vertexShader: VIEW_VERTEX,
    fragmentShader: /* glsl */ `
      uniform float uHalf;
      uniform vec3 uTint;
      uniform float uEdge;
      uniform float uWarm;
      varying vec3 vPos;
      varying vec3 vNormalV;
      varying vec3 vViewV;
      ${BOX_EDGE}
      void main() {
        float ndv = abs(dot(normalize(vNormalV), normalize(vViewV)));
        float fresnel = pow(1.0 - ndv, 3.0);
        float mid = boxMid(vPos, uHalf);
        float bevel = smoothstep(0.84, 0.98, mid);
        float line = 1.0 - smoothstep(0.0, 0.045, abs(mid - 0.95));
        float inner = (1.0 - smoothstep(0.0, 0.02, abs(mid - 0.84))) * 0.35;
        vec3 q = vPos / uHalf;
        float sheen = 1.0 - smoothstep(0.0, 0.16, abs(fract((q.x + q.y * 1.4 - q.z) * 0.36 + 0.2) - 0.5));
        float core = exp(-dot(q, q) * 1.7);
        vec3 col = uTint * (0.02 + fresnel * 0.3 + sheen * 0.04);
        col += mix(uTint, vec3(0.7, 0.95, 1.0), 0.3) * uEdge * (bevel * 0.08 + line * 0.42 + inner * 0.6);
        col += vec3(1.0, 0.7, 0.28) * core * uWarm * 0.3;
        col += vec3(1.0, 0.7, 0.3) * bevel * uWarm * 0.14 * (0.5 - 0.5 * q.y);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

export function coreBox(half) {
  return new THREE.ShaderMaterial({
    uniforms: { uHalf: { value: half }, uPulse: { value: 1 } },
    vertexShader: VIEW_VERTEX,
    fragmentShader: /* glsl */ `
      uniform float uHalf;
      uniform float uPulse;
      varying vec3 vPos;
      varying vec3 vNormalV;
      varying vec3 vViewV;
      ${BOX_EDGE}
      void main() {
        float ndv = abs(dot(normalize(vNormalV), normalize(vViewV)));
        float mid = boxMid(vPos, uHalf);
        float frame = smoothstep(0.7, 0.95, mid);
        float centre = 1.0 - smoothstep(0.0, 0.75, mid);
        vec3 col = vec3(1.0, 0.6, 0.18) * 0.5;
        col += vec3(1.0, 0.78, 0.36) * centre * 1.25;
        col += vec3(1.0, 0.78, 0.4) * frame * 1.7;
        col *= 0.55 + 0.45 * ndv;
        gl_FragColor = vec4(col * uPulse, 1.0);
      }
    `,
  });
}

/** Glass tube shell: the rim (grazing angles) glows, the middle stays clear. */
export function glassTube(rim, options = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uRim: { value: new THREE.Color(rim) },
      uStrength: { value: options.strength ?? 1 },
      uFill: { value: options.fill ?? 0.03 },
    },
    vertexShader: VIEW_VERTEX,
    fragmentShader: /* glsl */ `
      uniform vec3 uRim;
      uniform float uStrength;
      uniform float uFill;
      varying vec3 vNormalV;
      varying vec3 vViewV;
      void main() {
        vec3 n = normalize(vNormalV);
        float ndv = abs(dot(n, normalize(vViewV)));
        float rim = pow(1.0 - ndv, 2.6);
        float gloss = smoothstep(0.93, 0.99, dot(n, normalize(vec3(-0.25, 0.75, 0.6))));
        vec3 col = uRim * (rim * uStrength + uFill) + vec3(0.6, 0.85, 1.0) * gloss * 0.14;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/** Dark inner conduit with teal packets that always travel towards +uv.x. */
export function signalTube(length, offset, time) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: time,
      uLength: { value: length },
      uOffset: { value: offset },
    },
    vertexShader: VIEW_VERTEX,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uLength;
      uniform float uOffset;
      varying vec3 vNormalV;
      varying vec3 vViewV;
      varying vec2 vUv;
      float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }
      void main() {
        float ndv = abs(dot(normalize(vNormalV), normalize(vViewV)));
        float lanes = 9.0;
        float lane = floor(vUv.y * lanes);
        float across = abs(fract(vUv.y * lanes) - 0.5);
        float s = vUv.x * uLength + uOffset - uTime * 2.4;
        // Packets: bright head in the direction of travel, fading tail behind it.
        float f = fract(s / 4.6 + hash(lane + 1.0) * 0.45);
        float packet = smoothstep(0.38, 0.86, f) * (1.0 - smoothstep(0.9, 0.93, f));
        float bits = step(0.28 + 0.3 * hash(lane + floor(s * 3.2)), fract(s * 3.2 + lane * 0.37));
        float mask = 1.0 - smoothstep(0.3, 0.46, across);
        float glow = exp(-pow(abs(f - 0.8) * 5.0, 2.0));
        vec3 col = vec3(0.008, 0.024, 0.045) * (0.5 + ndv);
        col += vec3(0.05, 0.15, 0.18) * (0.16 + glow * 0.5);
        col += vec3(0.26, 0.64, 0.72) * packet * bits * mask;
        col += vec3(0.9, 0.55, 0.2) * pow(1.0 - ndv, 3.0) * 0.25;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

export function floor(cubes, gears) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uCubes: { value: cubes }, uGears: { value: gears } },
    vertexShader: /* glsl */ `
      varying vec2 vXZ;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vXZ = w.xz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uCubes[4];
      uniform float uGears[3];
      varying vec2 vXZ;
      void main() {
        vec3 col = vec3(0.0);
        for (int i = 0; i < 4; i++) {
          vec2 d = (vXZ - vec2(uCubes[i], 0.0)) * vec2(0.62, 0.55);
          col += vec3(1.0, 0.66, 0.26) * 0.05 * exp(-dot(d, d));
        }
        for (int i = 0; i < 3; i++) {
          vec2 d = (vXZ - vec2(uGears[i], 0.0)) * vec2(0.7, 0.6);
          col += vec3(0.3, 0.58, 0.66) * 0.035 * exp(-dot(d, d));
        }
        // Platform: a faintly lit deck that ends in a thin bright lip.
        float deck = 1.0 - smoothstep(7.2, 7.32, vXZ.y);
        float lip = 1.0 - smoothstep(0.0, 0.07, abs(vXZ.y - 7.2));
        float fade = exp(-dot(vXZ, vXZ) * 0.0022);
        col += vec3(0.02, 0.06, 0.1) * deck * 0.05 * fade;
        col += vec3(0.2, 0.34, 0.42) * lip * 0.12 * fade;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/** Full-screen background: the site's ink (set from CSS) with faint light shafts. */
export function backdrop() {
  return new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { uAspect: { value: 1.6 }, uBase: { value: new THREE.Color() } },
    vertexShader: /* glsl */ `
      varying vec2 vNdc;
      void main() {
        vNdc = position.xy;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uAspect;
      uniform vec3 uBase;
      varying vec2 vNdc;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec2 p = vec2(vNdc.x * uAspect, vNdc.y);
        vec3 col = uBase;
        vec2 o = p - vec2(0.12, 2.3);
        float a = atan(o.x, -o.y);
        float shafts = 0.5 + 0.5 * sin(a * 26.0) * sin(a * 11.0 + 1.3);
        float cone = exp(-a * a * 6.8) * smoothstep(-0.7, 1.1, p.y) * (1.0 - smoothstep(0.55, 1.0, p.y) * 0.6);
        col += vec3(0.025, 0.085, 0.14) * shafts * cone * 0.14;
        col += (hash(gl_FragCoord.xy) - 0.5) * 0.0016;
        gl_FragColor = vec4(max(col, 0.0), 1.0);
      }
    `,
  });
}

/** Round, softly twinkling dots. `wave` turns the same points into a rolling surface. */
export function dots(time, dpr, { color, wave = false, opacity = 1 }) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: time,
      uDpr: dpr,
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uDpr;
      attribute float aSize;
      attribute float aSeed;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        ${
          wave
            ? `float h = sin(p.x * 0.32 + uTime * 0.28) * 1.3 + sin(p.z * 0.2 - p.x * 0.14 + uTime * 0.2) * 1.5;
               p.y += h;
               vAlpha = aSeed * (0.4 + 0.6 * smoothstep(-2.0, 2.4, h));`
            : `vAlpha = 0.6 + 0.4 * sin(uTime * 0.8 + aSeed * 6.2831);`
        }
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * uDpr;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = (1.0 - smoothstep(0.12, 0.5, d)) * vAlpha * uOpacity;
        gl_FragColor = vec4(uColor * a, 1.0);
      }
    `,
  });
}

function canvas2d(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext("2d")];
}

function colorTexture(canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Metal look painted into a matcap, so no lights or environment map are needed. */
export function metal({ base, body, light, rim }) {
  const size = 256;
  const [canvas, ctx] = canvas2d(size, size);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  const lobe = (x, y, radius, color) => {
    const g = ctx.createRadialGradient(x * size, y * size, 0, x * size, y * size, radius * size);
    g.addColorStop(0, color);
    g.addColorStop(1, `${color}00`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  };
  lobe(0.4, 0.36, 0.5, body);
  lobe(0.8, 0.62, 0.36, rim);
  lobe(0.2, 0.72, 0.24, body);
  lobe(0.36, 0.2, 0.2, light);
  lobe(0.62, 0.42, 0.1, light);

  return new THREE.MeshMatcapMaterial({ matcap: colorTexture(canvas) });
}

export function haloTexture() {
  const [canvas, ctx] = canvas2d(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255, 214, 140, 1)");
  g.addColorStop(0.3, "rgba(255, 190, 92, 0.42)");
  g.addColorStop(0.65, "rgba(220, 145, 58, 0.1)");
  g.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return colorTexture(canvas);
}

/** Text plate. Returns the texture and its width:height ratio. */
export function labelTexture(text, anisotropy) {
  const height = 192;
  const font = `600 112px "Bahnschrift", "Roboto Condensed", "Arial Narrow", Arial, sans-serif`;
  const squeeze = 0.82; // condensed lettering whatever font the system has
  const pad = 52;

  const [canvas, ctx] = canvas2d(16, 16);
  ctx.font = font;
  const width = Math.ceil(ctx.measureText(text).width * squeeze) + pad * 2;
  canvas.width = width;
  canvas.height = height;

  ctx.fillStyle = "rgba(3, 26, 41, 0.9)";
  ctx.beginPath();
  ctx.roundRect(5, 5, width - 10, height - 10, 26);
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = "rgba(150, 190, 204, 0.8)";
  ctx.stroke();

  ctx.font = font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f6d48f";
  ctx.setTransform(squeeze, 0, 0, 1, width / 2, height / 2 + 6);
  ctx.fillText(text, 0, 0);

  const texture = colorTexture(canvas);
  texture.anisotropy = anisotropy;
  return { texture, ratio: width / height };
}
