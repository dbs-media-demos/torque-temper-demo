import * as THREE from "three";
import type { SystemId } from "@/content/services";
import { rounded } from "../brake3d/parts";
import { breathe, dpr, makeRenderer, roomEnvironment, warmUp } from "../gpu";

/**
 * "Inside your car" (desktop only, loaded behind the 3D gate in CarDiagram.tsx).
 *
 * An X-ray sedan you can turn. The body is the demo's own side profile, extruded and shaped
 * (tumblehome, tapered nose and tail), and drawn the way a lines plan draws a hull: sections every
 * 20 cm, the centreline, the beltline, over a faint fresnel shell. Inside sit the eight systems as
 * real lit metal (engine, gearbox and driveshaft, brakes, springs, AC, battery and harness, tyres,
 * exhaust) casting soft shadows on the floor. The chosen system glows signal orange and the camera
 * swings round to show it; dragging turns the car, scrolling turns it slowly too.
 *
 * When the section comes up, a scan line draws the body from nose to tail and each system lights
 * in turn before it settles on the chosen one. Nothing draws until `warm()` has compiled every shader
 * and drawn one hidden frame; then it renders only while something moves, it's on screen and the tab is shown.
 * Built from primitives, no model file. Units: metres; the nose points to +x.
 */
export type XrayCar = {
  /** Lights a system; with `swing` the camera also turns to its best angle. */
  select: (id: SystemId, swing?: boolean) => void;
  setScroll: (p: number) => void;
  drag: (dx: number, dy: number) => void;
  setVisible: (v: boolean) => void;
  resize: () => void;
  /** Compiles the shaders and draws one hidden frame; the canvas may show after this. */
  warm: () => Promise<void>;
  /** The scan and the roll call of systems, once. */
  reveal: () => void;
  /** Screen pixels of each system's marker. */
  anchors: () => Record<SystemId, { x: number; y: number; behind: boolean }>;
  /** A finished frame with `id` lit, at w×h, as a PNG data URL (the stills). */
  still: (id: SystemId, w: number, h: number) => string;
  dispose: () => void;
};

export const SYSTEM_ORDER: SystemId[] = ["engine", "transmission", "brakes", "suspension", "ac", "electrical", "tires", "exhaust"];

const SIGNAL = new THREE.Color("#ff5b1f");
const CHALK = new THREE.Color("#efece6");
const WB = 1.415; // half wheelbase
const TRACK = 0.79; // half track
const WHEEL_R = 0.335;
const AXLE_Y = WHEEL_R;

/** The best angle to see each system from (azimuth from +z toward +x, elevation). */
const VIEW: Record<SystemId, { az: number; el: number }> = {
  engine: { az: 1.05, el: 0.42 },
  transmission: { az: 1.45, el: 0.3 },
  brakes: { az: 0.62, el: 0.2 },
  suspension: { az: 0.5, el: 0.26 },
  ac: { az: 1.25, el: 0.32 },
  electrical: { az: 0.95, el: 0.46 },
  tires: { az: 0.45, el: 0.18 },
  exhaust: { az: -0.75, el: 0.14 },
};

const MARK: Record<SystemId, [number, number, number]> = {
  engine: [1.68, 0.98, 0.05],
  transmission: [1.12, 0.62, 0.0],
  brakes: [WB, AXLE_Y, TRACK - 0.12],
  suspension: [-WB, 0.78, TRACK - 0.16],
  ac: [2.18, 0.56, 0.38],
  electrical: [1.62, 0.92, -0.56],
  tires: [-WB, AXLE_Y + 0.24, TRACK + 0.1],
  exhaust: [-1.78, 0.24, 0.32],
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** The side profile: rear bumper → sill and arches → nose → hood, glass, roof → tail. */
function profile(): THREE.Vector2[] {
  const pts: THREE.Vector2[] = [];
  const P = (x: number, y: number) => pts.push(new THREE.Vector2(x, y));
  const ARCH = 0.43;
  const SILL = 0.25;
  const arch = (cx: number) => {
    const dx = Math.sqrt(ARCH * ARCH - (SILL - AXLE_Y) ** 2);
    const a0 = Math.atan2(SILL - AXLE_Y, -dx);
    const a1 = Math.atan2(SILL - AXLE_Y, dx);
    // over the top, rear to front
    for (let i = 0; i <= 24; i++) {
      const a = a0 + ((a1 - a0 - Math.PI * 2) * i) / 24;
      P(cx + Math.cos(a) * ARCH, AXLE_Y + Math.sin(a) * ARCH);
    }
  };
  P(-2.3, 0.3);
  P(-2.12, SILL);
  arch(-WB);
  P(0, SILL - 0.01);
  arch(WB);
  P(2.18, SILL + 0.01);
  P(2.33, 0.33);
  P(2.4, 0.48);
  P(2.39, 0.62);
  P(2.3, 0.73);
  P(1.95, 0.8);
  P(1.4, 0.86);
  P(0.95, 0.9);
  P(0.6, 1.1);
  P(0.18, 1.35);
  P(-0.22, 1.39);
  P(-0.6, 1.37);
  P(-0.92, 1.29);
  P(-1.25, 1.1);
  P(-1.62, 0.95);
  P(-2.1, 0.92);
  P(-2.36, 0.86);
  P(-2.43, 0.72);
  P(-2.42, 0.5);
  return rounded(pts, 0.025, 2, 2);
}

/** Narrower above the beltline (tumblehome) and toward the nose and tail. */
function widthAt(x: number, y: number) {
  let k = 1 - 0.36 * smooth(0.88, 1.4, y);
  k *= 1 - 0.13 * Math.pow(clamp01((x - 1.75) / 0.65), 2);
  k *= 1 - 0.1 * Math.pow(clamp01((-x - 1.85) / 0.6), 2);
  k *= 1 - 0.04 * smooth(0.4, 0.25, y);
  return k;
}

function bodyGeometry() {
  const shape = new THREE.Shape(profile());
  const DEPTH = 1.0;
  const g = new THREE.ExtrudeGeometry(shape, { depth: DEPTH, steps: 6, curveSegments: 1, bevelEnabled: true, bevelThickness: 0.42, bevelSize: 0.05, bevelSegments: 8 });
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i) - DEPTH / 2;
    p.setZ(i, z * widthAt(x, y));
  }
  g.computeVertexNormals();
  return g;
}

/** Cross-sections of a triangle soup with the plane `axis = value`, as line segments. */
function slice(geo: THREE.BufferGeometry, axis: 0 | 1 | 2, value: number, out: number[]) {
  const a = geo.attributes.position.array as ArrayLike<number>;
  const v = [0, 0, 0].map(() => new THREE.Vector3());
  const hits: THREE.Vector3[] = [];
  for (let i = 0; i < a.length; i += 9) {
    for (let k = 0; k < 3; k++) v[k].set(a[i + k * 3], a[i + k * 3 + 1], a[i + k * 3 + 2]);
    hits.length = 0;
    for (let k = 0; k < 3; k++) {
      const p = v[k];
      const q = v[(k + 1) % 3];
      const dp = p.getComponent(axis) - value;
      const dq = q.getComponent(axis) - value;
      if (dp > 0 !== dq > 0) hits.push(p.clone().lerp(q, dp / (dp - dq)));
    }
    if (hits.length === 2) out.push(hits[0].x, hits[0].y, hits[0].z, hits[1].x, hits[1].y, hits[1].z);
  }
}

const LINE_VERT = /* glsl */ `varying float vX; varying vec3 vN; varying vec3 vV;
  void main(){ vX = position.x; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * mv; }`;

export async function createXrayCar(
  canvas: HTMLCanvasElement,
  opts: { strict?: boolean; onFrame?: (t: number, chained: boolean, since: number) => void; initial?: SystemId } = {},
): Promise<XrayCar> {
  const renderer = makeRenderer(canvas, opts.strict ?? true);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const env = await roomEnvironment(renderer, 0.04);
  scene.environment = env;
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(26, 16 / 9, 0.3, 60);
  const TARGET = new THREE.Vector3(0.2, 0.42, 0);

  const sun = new THREE.DirectionalLight("#fff1e2", 2.2);
  sun.position.set(2.5, 7, 3.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 8;
  sun.shadow.blurSamples = 16;
  sun.shadow.bias = -0.0005;
  Object.assign(sun.shadow.camera, { left: -3.2, right: 3.2, top: 2.4, bottom: -2.4, near: 2, far: 14 });
  scene.add(sun);
  const rim = new THREE.DirectionalLight("#b9cdf5", 1.1);
  rim.position.set(-5, 2.5, -4);
  scene.add(rim);

  // floor: only the shadows show, on the section's own blueprint background
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), new THREE.ShadowMaterial({ color: "#000000", opacity: 0.42 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  // and a soft contact shadow under the body
  const blobTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    grad.addColorStop(0, "rgba(0,0,0,0.55)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.5), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.002;
  scene.add(blob);

  const car = new THREE.Group();
  scene.add(car);

  await breathe();

  // ── Body: shell + lines ──
  const body = bodyGeometry();
  await breathe();
  const reveal = { x: -3 };
  const lineUniforms = { uReveal: { value: -3 }, uColor: { value: CHALK.clone() }, uScan: { value: SIGNAL.clone() } };
  const shellMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { ...lineUniforms, uOpacity: { value: 0.22 } },
    vertexShader: LINE_VERT,
    fragmentShader: /* glsl */ `uniform float uReveal; uniform vec3 uColor; uniform vec3 uScan; uniform float uOpacity; varying float vX; varying vec3 vN; varying vec3 vV;
      void main(){
        float shown = step(uReveal, vX);
        float band = exp(-pow((vX - uReveal) / 0.07, 2.0));
        float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4);
        float a = (rim * uOpacity + band * 0.35) * shown;
        gl_FragColor = vec4(mix(uColor, uScan, band), a);
      }`,
  });
  car.add(new THREE.Mesh(body, shellMat));

  await breathe();
  const segs: number[] = [];
  const cuts: [0 | 1 | 2, number][] = [];
  for (let x = -2.24; x <= 2.36; x += 0.32) cuts.push([0, x]);
  for (const z of [0, 0.62, -0.62]) cuts.push([2, z]);
  cuts.push([1, 0.9]);
  for (let i = 0; i < cuts.length; i++) {
    slice(body, cuts[i][0], cuts[i][1], segs);
    if (i % 4 === 3) await breathe();
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(segs, 3));
  lineGeo.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(segs.length), 3));
  const lineMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...lineUniforms, uOpacity: { value: 0.34 } },
    vertexShader: LINE_VERT,
    fragmentShader: /* glsl */ `uniform float uReveal; uniform vec3 uColor; uniform vec3 uScan; uniform float uOpacity; varying float vX;
      void main(){
        float shown = step(uReveal, vX);
        float band = exp(-pow((vX - uReveal) / 0.06, 2.0));
        gl_FragColor = vec4(mix(uColor, uScan, band), (uOpacity + band) * shown);
      }`,
  });
  car.add(new THREE.LineSegments(lineGeo, lineMat));

  await breathe();

  // ── Systems ──
  type Sys = { group: THREE.Group; mat: THREE.MeshStandardMaterial; lit: number; base: THREE.Color };
  const systems = {} as Record<SystemId, Sys>;
  const metal = (hex: string, rough = 0.42, m = 0.85) => new THREE.MeshStandardMaterial({ color: hex, metalness: m, roughness: rough, emissive: SIGNAL.clone(), emissiveIntensity: 0 });
  for (const id of SYSTEM_ORDER) {
    const mat = id === "tires" ? metal("#1d1e21", 0.86, 0.05) : metal("#75787e");
    const group = new THREE.Group();
    systems[id] = { group, mat, lit: 0, base: mat.color.clone() };
    car.add(group);
  }
  const add = (id: SystemId, geo: THREE.BufferGeometry, x: number, y: number, z: number, rot?: [number, number, number], mat?: THREE.Material) => {
    const m = new THREE.Mesh(geo, mat ?? systems[id].mat);
    m.position.set(x, y, z);
    if (rot) m.rotation.set(...rot);
    m.castShadow = true;
    m.receiveShadow = true;
    systems[id].group.add(m);
    return m;
  };
  const tube = (id: SystemId, pts: [number, number, number][], r: number, seg = 64) =>
    add(id, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, 10), 0, 0, 0);
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d, 1, 1, 1);
  const cyl = (r: number, h: number, seg = 28) => new THREE.CylinderGeometry(r, r, h, seg);
  const wheels: [number, number][] = [
    [WB, TRACK],
    [WB, -TRACK],
    [-WB, TRACK],
    [-WB, -TRACK],
  ];

  // engine: block, head, cam cover, intake runners, pulleys
  add("engine", box(0.46, 0.36, 0.66), 1.7, 0.6, 0);
  add("engine", box(0.42, 0.12, 0.62), 1.66, 0.84, 0, [0, 0, 0.12]);
  add("engine", box(0.3, 0.06, 0.58), 1.64, 0.93, 0, [0, 0, 0.12]);
  for (let i = 0; i < 4; i++) add("engine", cyl(0.028, 0.22, 12), 1.48, 0.86, -0.24 + i * 0.16, [0, 0, 1.1]);
  add("engine", cyl(0.075, 0.05), 1.7, 0.55, 0.36, [Math.PI / 2, 0, 0]);
  add("engine", cyl(0.05, 0.05), 1.82, 0.72, 0.36, [Math.PI / 2, 0, 0]);
  // transmission: bell housing, case, driveshaft, diff, half shafts
  add("transmission", new THREE.CylinderGeometry(0.2, 0.15, 0.24, 28), 1.36, 0.52, 0, [0, 0, Math.PI / 2]);
  add("transmission", box(0.42, 0.24, 0.26), 1.06, 0.46, 0);
  add("transmission", cyl(0.032, 2.0, 14), -0.15, 0.36, 0, [0, 0, Math.PI / 2 + 0.03]);
  add("transmission", new THREE.SphereGeometry(0.13, 24, 16), -WB, AXLE_Y + 0.02, 0);
  for (const [x] of [[WB], [-WB]]) add("transmission", cyl(0.026, TRACK * 2 - 0.3, 12), x, AXLE_Y, 0, [Math.PI / 2, 0, 0]);
  // brakes: disc + caliper inside each wheel
  for (const [x, z] of wheels) {
    const s = Math.sign(z);
    add("brakes", cyl(0.17, 0.028, 40), x, AXLE_Y, z - s * 0.1, [Math.PI / 2, 0, 0]);
    add("brakes", box(0.12, 0.09, 0.07), x + 0.1, AXLE_Y + 0.12, z - s * 0.1, [0, 0, -0.7]);
  }
  await breathe();
  // suspension: coil springs and struts over each wheel
  for (const [x, z] of wheels) {
    const s = Math.sign(z);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 160; i++) {
      const a = (i / 160) * Math.PI * 2 * 6;
      pts.push(new THREE.Vector3(x + Math.cos(a) * 0.075, 0.46 + (i / 160) * 0.34, z - s * 0.17 + Math.sin(a) * 0.075));
    }
    const spring = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 320, 0.012, 6), systems.suspension.mat);
    spring.castShadow = true;
    systems.suspension.group.add(spring);
    add("suspension", cyl(0.025, 0.5, 12), x, 0.62, z - s * 0.17);
    add("suspension", box(0.5, 0.03, 0.06), x - 0.05, AXLE_Y - 0.08, z - s * 0.3, [0, s * 0.5, 0]);
  }
  // AC: condenser behind the grille, compressor, lines to the evaporator under the dash
  add("ac", box(0.04, 0.32, 1.1), 2.22, 0.5, 0);
  add("ac", cyl(0.07, 0.16), 1.88, 0.42, 0.38, [Math.PI / 2, 0, 0]);
  add("ac", box(0.22, 0.18, 0.5), 0.86, 0.7, 0.18);
  tube("ac", [[2.2, 0.62, 0.4], [1.98, 0.72, 0.46], [1.4, 0.76, 0.44], [0.98, 0.74, 0.3]], 0.016);
  tube("ac", [[1.88, 0.42, 0.46], [1.6, 0.4, 0.5], [1.2, 0.56, 0.42], [0.98, 0.66, 0.3]], 0.016);
  // electrical: battery, alternator, harness to the dash and the tail
  add("electrical", box(0.26, 0.2, 0.17), 1.66, 0.78, -0.58);
  add("electrical", cyl(0.06, 0.1), 1.86, 0.62, -0.36, [Math.PI / 2, 0, 0]);
  tube("electrical", [[1.66, 0.88, -0.5], [1.3, 0.9, -0.5], [0.9, 0.86, -0.4], [0.6, 0.85, -0.2]], 0.014);
  tube("electrical", [[0.9, 0.86, -0.4], [0.4, 0.34, -0.66], [-1.0, 0.34, -0.7], [-2.1, 0.7, -0.62], [-2.3, 0.82, -0.5]], 0.012, 96);
  await breathe();
  // tyres
  for (const [x, z] of wheels) {
    add("tires", new THREE.TorusGeometry(WHEEL_R - 0.085, 0.085, 18, 64), x, AXLE_Y, z, undefined, systems.tires.mat);
    add("tires", cyl(WHEEL_R - 0.11, 0.16, 40), x, AXLE_Y, z, [Math.PI / 2, 0, 0], new THREE.MeshStandardMaterial({ color: "#8f9297", metalness: 1, roughness: 0.3, transparent: true, opacity: 0.35, depthWrite: false }));
  }
  // exhaust: manifold, cat, pipe under the floor, muffler, tailpipe
  tube("exhaust", [[1.62, 0.5, 0.3], [1.5, 0.28, 0.24], [1.15, 0.2, 0.18], [0.4, 0.19, 0.18], [-1.0, 0.2, 0.2], [-1.62, 0.24, 0.28], [-2.42, 0.26, 0.36]], 0.032, 120);
  add("exhaust", new THREE.CapsuleGeometry(0.08, 0.32, 6, 20), 0.75, 0.2, 0.18, [0, 0, Math.PI / 2]);
  add("exhaust", new THREE.CapsuleGeometry(0.13, 0.36, 6, 24), -1.78, 0.25, 0.3, [0, 0, Math.PI / 2]);

  const markers = Object.fromEntries(SYSTEM_ORDER.map((id) => [id, new THREE.Vector3(...MARK[id])])) as Record<SystemId, THREE.Vector3>;

  await breathe();

  // ── State ──
  const state = {
    active: opts.initial ?? ("brakes" as SystemId),
    az: VIEW[opts.initial ?? "brakes"].az,
    el: VIEW[opts.initial ?? "brakes"].el,
    goal: { ...VIEW[opts.initial ?? "brakes"] },
    scroll: 0,
    shownScroll: 0,
    visible: true,
    revealT0: -1,
    revealed: false,
    dist: 7.7,
  };
  const size = { w: 1, h: 1 };
  let raf = 0;
  let last = 0;
  let firstFrame = false;
  let gone = false;
  let started = false; // nothing draws in the loop until warm() is done
  let chained = false; // this frame was asked for by the previous one
  const now = () => performance.now() / 1000;

  function resize() {
    size.w = canvas.clientWidth || 1;
    size.h = canvas.clientHeight || 1;
    renderer.setPixelRatio(dpr());
    renderer.setSize(size.w, size.h, false);
    camera.aspect = size.w / size.h;
    camera.updateProjectionMatrix();
    kick();
  }

  function placeCamera() {
    const az = state.az + state.shownScroll * 0.55;
    const d = state.dist;
    camera.position.set(Math.sin(az) * Math.cos(state.el) * d, TARGET.y + Math.sin(state.el) * d, Math.cos(az) * Math.cos(state.el) * d);
    camera.lookAt(TARGET);
  }

  /** Which systems glow right now: the chosen one, or the roll call while revealing. */
  function litTarget(id: SystemId, t: number) {
    if (state.revealT0 >= 0 && !state.revealed) {
      const call = t - 1.25;
      if (call < 0) return 0;
      const i = Math.floor(call / 0.2);
      if (i < SYSTEM_ORDER.length) return SYSTEM_ORDER[i] === id ? 1 : 0;
    }
    return id === state.active ? 1 : 0;
  }

  function step(dt: number) {
    const t = state.revealT0 >= 0 ? now() - state.revealT0 : 0;
    let moving = false;
    if (state.revealT0 >= 0 && !state.revealed) {
      reveal.x = 2.7 - 5.4 * smooth(0, 1.3, t);
      if (t > 1.25 + SYSTEM_ORDER.length * 0.2 + 0.1) state.revealed = true;
      moving = true;
    }
    lineUniforms.uReveal.value = reveal.x;
    const k = 1 - Math.exp(-dt * 3.2);
    const dAz = state.goal.az - state.az;
    const dEl = state.goal.el - state.el;
    state.az += dAz * k;
    state.el += dEl * k;
    const dS = state.scroll - state.shownScroll;
    state.shownScroll += dS * (1 - Math.exp(-dt * 5));
    if (Math.abs(dAz) + Math.abs(dEl) + Math.abs(dS) > 0.0005) moving = true;
    for (const id of SYSTEM_ORDER) {
      const s = systems[id];
      const goal = litTarget(id, t);
      s.lit += (goal - s.lit) * (1 - Math.exp(-dt * (goal > s.lit ? 14 : 5)));
      if (Math.abs(goal - s.lit) > 0.002) moving = true;
      s.mat.emissiveIntensity = s.lit * (id === "tires" ? 0.75 : 0.9);
      s.mat.color.copy(s.base).lerp(SIGNAL, s.lit * 0.75);
    }
    placeCamera();
    return moving;
  }

  function render(ts: number, wasChained: boolean, since: number) {
    renderer.render(scene, camera);
    if (!firstFrame) {
      firstFrame = true;
      canvas.dataset.ready = "true";
    }
    opts.onFrame?.(ts, wasChained, since);
  }

  function loop(ts: number) {
    raf = 0;
    const since = performance.now();
    const wasChained = chained;
    chained = false;
    if (!state.visible || document.hidden) return;
    const n = now();
    const dt = Math.min(0.05, n - last);
    last = n;
    const moving = step(dt);
    render(ts, wasChained, since);
    if (moving) {
      chained = true;
      raf = requestAnimationFrame(loop);
    }
  }
  function kick() {
    if (!raf && started && state.visible && !document.hidden) {
      last = now();
      chained = false;
      raf = requestAnimationFrame(loop);
    }
  }
  const onTab = () => {
    if (!document.hidden) return kick();
    cancelAnimationFrame(raf);
    raf = 0;
  };
  document.addEventListener("visibilitychange", onTab);

  const v = new THREE.Vector3();
  const toCam = new THREE.Vector3();
  resize();
  placeCamera();

  return {
    select(id, swing = true) {
      state.active = id;
      if (swing) state.goal = { ...VIEW[id] };
      kick();
    },
    setScroll(p) {
      state.scroll = p;
      kick();
    },
    drag(dx, dy) {
      state.goal.az -= dx * 0.006;
      state.goal.el = Math.min(0.75, Math.max(0.04, state.goal.el + dy * 0.004));
      // follow the hand closely
      state.az += (state.goal.az - state.az) * 0.6;
      state.el += (state.goal.el - state.el) * 0.6;
      kick();
    },
    setVisible(vis) {
      state.visible = vis;
      if (vis) kick();
    },
    resize,
    async warm() {
      await warmUp(renderer, scene, camera, () => gone);
      if (gone) return;
      started = true;
      kick();
    },
    reveal() {
      if (state.revealT0 >= 0) return;
      state.revealT0 = now();
      kick();
    },
    anchors() {
      const out = {} as Record<SystemId, { x: number; y: number; behind: boolean }>;
      for (const id of SYSTEM_ORDER) {
        v.copy(markers[id]);
        toCam.copy(camera.position).sub(v);
        // markers on the far side of the car fade back
        const behind = toCam.normalize().dot(new THREE.Vector3(v.x * 0.15, 0, v.z).normalize()) < -0.2;
        v.project(camera);
        out[id] = { x: (v.x * 0.5 + 0.5) * size.w, y: (-v.y * 0.5 + 0.5) * size.h, behind };
      }
      return out;
    },
    still(id, w, h) {
      cancelAnimationFrame(raf);
      raf = 0;
      state.visible = false;
      renderer.setPixelRatio(1);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      reveal.x = -3;
      lineUniforms.uReveal.value = -3;
      state.revealed = true;
      state.active = id;
      state.goal = { ...VIEW.brakes };
      state.dist = 7.0;
      state.az = VIEW.brakes.az + 0.25;
      state.el = VIEW.brakes.el + 0.08;
      for (const s of SYSTEM_ORDER) {
        systems[s].lit = s === id ? 1 : 0;
        systems[s].mat.emissiveIntensity = systems[s].lit * (s === "tires" ? 0.75 : 0.9);
        systems[s].mat.color.copy(systems[s].base).lerp(SIGNAL, systems[s].lit * 0.75);
      }
      placeCamera();
      renderer.render(scene, camera);
      return canvas.toDataURL("image/png");
    },
    dispose() {
      cancelAnimationFrame(raf);
      state.visible = false;
      document.removeEventListener("visibilitychange", onTab);
      gone = true;
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
      });
      blobTex.dispose();
      env.dispose();
      renderer.dispose();
    },
  };
}
