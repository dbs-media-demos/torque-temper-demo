import * as THREE from "three";
import { breathe, dpr, makeRenderer, roomEnvironment, warmUp } from "../gpu";
import { TAU, arcLabel, circle, concentricAnisoMap, drillHoles, extrude, heatMask, lathe, padMap, rotorColorMap, rotorRoughMap, rounded, sector } from "./parts";

/**
 * Hero centrepiece (desktop only, loaded behind the 3D gate in Hero.tsx).
 *
 * A front brake corner with the wheel off, the way a tech sees it on the lift: a cross-drilled,
 * vented rotor with lathe-turned faces, the orange caliper, the pads, the hub and its studs.
 * Built from primitives and canvas textures, no model file. One warm spot light casts soft
 * shadows (caliper on the disc, studs on the hat), a cool rim light draws the edges and the
 * studio environment lives in the polished metal.
 *
 * Arrival (`intro`, untouched): the disc is spinning, the caliper bites, sparks come off the
 * trailing edge of the pads, the disc stops and its track glows, then cools through the heat-tint
 * colours. Scroll (`setProgress`, 0 → 1): the corner comes apart (caliper off, pads out) and the
 * camera pushes in on the worn outer pad, which the page frames, photographs and texts.
 * The pointer turns the corner a few degrees. Nothing draws until `warm()` has compiled every
 * shader and drawn one hidden frame; after that it renders only while on screen and the tab is shown.
 */
export type BrakeCorner = {
  setProgress: (p: number) => void;
  setPointer: (x: number, y: number) => void;
  setVisible: (v: boolean) => void;
  resize: () => void;
  /** Compiles the shaders and draws one hidden frame, then starts the loop. */
  warm: () => Promise<void>;
  intro: () => void;
  /** One finished, resting frame (the stills): "desktop" framing or "phone" (centred, closer). */
  still: (view: "desktop" | "phone") => void;
  /** Canvas pixels of the labelled points, for the DOM callouts. */
  anchors: () => Record<AnchorId, { x: number; y: number }>;
  dispose: () => void;
};

export type AnchorId = "caliper" | "stud" | "pad" | "rotor";

/** The frame the stills are rendered at; the canvas crops it like `object-fit: cover` at this position. */
export const REF = { w: 16, h: 9, x: 0.62, y: 0.5 };
/** Where the corner sits in that frame at rest, and where the pad sits once the page has framed it. */
const AT_REST = { x: 0.735, y: 0.44, dist: 9.6 };
const FRAMED = { x: 0.7, y: 0.47, dist: 7.8 };
const PHONE = { x: 0.56, y: 0.57, dist: 8.6 };
const FOV = 22;
/** The caliper sits at about two o'clock on the disc. */
const CAL_A = 0.62;

/** Adds light without writing alpha: on the transparent canvas, glow lands on the photo behind. */
const ADD = {
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
  toneMapped: false,
} as const;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export async function createBrakeCorner(
  canvas: HTMLCanvasElement,
  opts: { strict?: boolean; onFrame?: (t: number, chained: boolean, since: number) => void; label?: string; font?: string } = {},
): Promise<BrakeCorner> {
  const renderer = makeRenderer(canvas, opts.strict ?? true);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const env = await roomEnvironment(renderer, 0.035);
  scene.environment = env;
  scene.environmentIntensity = 0.7;
  scene.environmentRotation.set(0.2, -0.9, 0);

  const camera = new THREE.PerspectiveCamera(FOV, REF.w / REF.h, 0.5, 60);

  await breathe();

  // ── Light: warm key from the upper left (soft shadows), cool rim behind right, shop-orange fill below ──
  const key = new THREE.SpotLight("#ffe6cc", 150, 30, 0.42, 0.9, 1.6);
  key.position.set(4.5, 7.5, 6.5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 6;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.015;
  key.shadow.camera.near = 4;
  key.shadow.camera.far = 22;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight("#cfe0ff", 2.4);
  rim.position.set(-6, 2.5, -5);
  scene.add(rim);
  const fill = new THREE.PointLight("#ff7a3a", 9, 12, 1.6);
  fill.position.set(-3.5, -3.2, 3.5);
  scene.add(fill);

  // ── Materials ──
  const color = rotorColorMap();
  await breathe();
  const rough = rotorRoughMap();
  await breathe();
  const aniso = concentricAnisoMap();
  await breathe();
  const heat = heatMask();
  await breathe();
  const pad = padMap();
  await breathe();
  const tex = { color, rough, aniso, heat, pad };
  const rotorMat = new THREE.MeshPhysicalMaterial({
    color: "#ffffff",
    map: tex.color,
    metalness: 1,
    roughness: 1,
    roughnessMap: tex.rough,
    anisotropy: 0.6,
    anisotropyMap: tex.aniso,
    emissive: new THREE.Color("#000000"),
    emissiveMap: tex.heat,
    emissiveIntensity: 0,
  });
  const castMat = new THREE.MeshStandardMaterial({ color: "#3a3a3d", metalness: 0.85, roughness: 0.62 });
  const hatMat = new THREE.MeshPhysicalMaterial({ color: "#1d1e21", metalness: 0.6, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  const hubMat = new THREE.MeshStandardMaterial({ color: "#b9b6b0", metalness: 1, roughness: 0.3, side: THREE.DoubleSide });
  const studMat = new THREE.MeshStandardMaterial({ color: "#d4ab55", metalness: 1, roughness: 0.32, side: THREE.DoubleSide });
  const caliperMat = new THREE.MeshPhysicalMaterial({ color: "#f4561c", metalness: 0, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.05 });
  const padFaceMat = new THREE.MeshStandardMaterial({ color: "#ffffff", map: tex.pad, metalness: 0.15, roughness: 0.92 });
  const backingMat = new THREE.MeshStandardMaterial({ color: "#26272a", metalness: 0.7, roughness: 0.48 });
  const boltMat = new THREE.MeshStandardMaterial({ color: "#9c9a95", metalness: 1, roughness: 0.28 });

  const shadowy = <T extends THREE.Object3D>(o: T, cast = true, receive = true) => {
    o.traverse((m) => {
      if ((m as THREE.Mesh).isMesh) {
        m.castShadow = cast;
        m.receiveShadow = receive;
      }
    });
    return o;
  };

  // ── The corner (local: disc in the xy plane, outboard face toward +z) ──
  const corner = new THREE.Group();
  const spin = new THREE.Group(); // rotor, hat, hub and studs turn together
  corner.add(spin);

  const holes = drillHoles(12);
  const outerPlate = extrude(circle(0, 0, 1, 180), [circle(0, 0, 0.6, 120, true), ...holes], { depth: 0.07, bevel: 0.008, segments: 2 });
  const innerPlate = extrude(circle(0, 0, 1, 180), [circle(0, 0, 0.67, 120, true), ...holes], { depth: 0.07, bevel: 0.008, segments: 2 });
  const plateO = new THREE.Mesh(outerPlate, rotorMat);
  plateO.position.z = 0.062;
  const plateI = new THREE.Mesh(innerPlate, rotorMat);
  plateI.position.z = -0.14;
  spin.add(shadowy(plateO), shadowy(plateI));

  await breathe();

  // curved cooling vanes between the plates
  const VANES = 44;
  const vaneGeo = new THREE.BoxGeometry(0.3, 0.022, 0.13);
  const vanes = new THREE.InstancedMesh(vaneGeo, castMat, VANES);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (let i = 0; i < VANES; i++) {
    const a = (i / VANES) * TAU;
    const r = 0.83;
    q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), a + 0.32);
    m4.compose(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0), q, new THREE.Vector3(1, 1, 1));
    vanes.setMatrixAt(i, m4);
  }
  spin.add(shadowy(vanes));

  // the hat: a short open cylinder from the outer plate to the mounting face
  const hatWall = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.3, 120, 1, true).rotateX(Math.PI / 2), hatMat);
  hatWall.position.z = 0.27;
  const STUD_R = 0.355;
  const studHoles = [0, 1, 2, 3, 4].map((k) => {
    const a = Math.PI / 2 + (k / 5) * TAU;
    return circle(Math.cos(a) * STUD_R, Math.sin(a) * STUD_R, 0.05, 24, true);
  });
  const hatFace = new THREE.Mesh(extrude(circle(0, 0, 0.6, 120), [circle(0, 0, 0.215, 64, true), ...studHoles], { depth: 0.04, bevel: 0.012, segments: 3 }), hatMat);
  hatFace.position.z = 0.4;
  spin.add(shadowy(hatWall), shadowy(hatFace));

  // hub nose through the centre bore
  const hub = new THREE.Mesh(
    lathe(
      [
        [0.0, 0.62],
        [0.11, 0.62],
        [0.145, 0.605],
        [0.16, 0.58],
        [0.165, 0.55],
        [0.2, 0.545],
        [0.207, 0.53],
        [0.207, 0.34],
      ],
      64,
    ),
    hubMat,
  );
  spin.add(shadowy(hub));

  // threaded wheel studs
  const thread: [number, number][] = [[0, 0.86], [0.018, 0.86], [0.03, 0.845]];
  for (let z = 0.835; z > 0.44; z -= 0.014) thread.push([z % 0.028 < 0.014 ? 0.031 : 0.027, z]);
  thread.push([0.03, 0.44], [0.05, 0.44], [0.05, 0.4]);
  const studGeo = lathe(thread, 20);
  const studTips: THREE.Object3D[] = [];
  for (let k = 0; k < 5; k++) {
    const a = Math.PI / 2 + (k / 5) * TAU;
    const s = new THREE.Mesh(studGeo, studMat);
    s.position.set(Math.cos(a) * STUD_R, Math.sin(a) * STUD_R, 0);
    spin.add(shadowy(s));
    const tip = new THREE.Object3D();
    tip.position.set(s.position.x, s.position.y, 0.86);
    spin.add(tip);
    studTips.push(tip);
  }

  // heat glow: a soft additive band just off each face of the track
  const glowMat = new THREE.ShaderMaterial({
    ...ADD,
    uniforms: { uHeat: { value: 0 }, uColor: { value: new THREE.Color("#ff5a14") } },
    vertexShader: /* glsl */ `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `uniform float uHeat; uniform vec3 uColor; varying vec2 vP;
      void main(){ float r = length(vP); float b = exp(-pow((r-0.84)/0.13, 2.0)); gl_FragColor = vec4(uColor * b * uHeat * 0.55, 1.0); }`,
  });
  const glowGeo = new THREE.RingGeometry(0.55, 1.18, 128, 1);
  const glowFront = new THREE.Mesh(glowGeo, glowMat);
  glowFront.position.z = 0.15;
  const glowBack = new THREE.Mesh(glowGeo, glowMat);
  glowBack.position.z = -0.15;
  spin.add(glowFront, glowBack);

  await breathe();

  // ── Caliper (fixed, four-piston) ──
  const span = 0.54;
  // inner edge scalloped round the two piston bores, so it reads as a cast part and not a plain arc
  const calOutline = rounded(
    sector(0.68, 1.15, CAL_A - span, CAL_A + span, 60).map((p) => {
      const r = p.length();
      if (r > 0.9) return p;
      const a = Math.atan2(p.y, p.x) - CAL_A;
      const bump = Math.exp(-Math.pow((Math.abs(a) - 0.25) / 0.11, 2));
      return p.multiplyScalar((r - 0.075 * bump) / r);
    }),
    0.02,
    4,
    5,
  );
  const caliper = new THREE.Group();
  const calBody = new THREE.Mesh(extrude(calOutline, [], { depth: 0.56, bevel: 0.12, bevelSize: 0.06, segments: 10, crease: 1.2 }), caliperMat);
  calBody.position.z = -0.28;
  caliper.add(calBody);
  await breathe();
  // the shop's name painted round the outboard face
  const labelTex = opts.label ? arcLabel(opts.label.toUpperCase(), 0.95, CAL_A, 0.84, 0.115, 2.6, opts.font ?? "Archivo, sans-serif") : null;
  const labelMat = new THREE.MeshStandardMaterial({ color: "#ffffff", map: labelTex, transparent: true, roughness: 0.4, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2 });
  if (labelTex) {
    const label = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), labelMat);
    label.position.z = 0.401;
    label.receiveShadow = true;
    caliper.add(label);
  }
  // bridge bolts and the bleed nipple
  const boltGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.06, 6).rotateX(Math.PI / 2);
  for (const off of [-0.36, 0.36]) {
    const a = CAL_A + off;
    const b = new THREE.Mesh(boltGeo, boltMat);
    b.position.set(Math.cos(a) * 1.04, Math.sin(a) * 1.04, 0.41);
    caliper.add(b);
  }
  const bleed = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.12, 12), boltMat);
  bleed.position.set(Math.cos(CAL_A + 0.18) * 1.19, Math.sin(CAL_A + 0.18) * 1.19, -0.12);
  bleed.rotation.z = CAL_A + 0.18 - Math.PI / 2;
  caliper.add(bleed);
  corner.add(shadowy(caliper));

  await breathe();

  // ── Pads: worn friction material on a steel backing plate ──
  const padShape = rounded(sector(0.71, 0.975, CAL_A - 0.42, CAL_A + 0.42, 30), 0.015, 3, 3);
  const backShape = rounded(sector(0.685, 1.0, CAL_A - 0.47, CAL_A + 0.47, 30), 0.015, 3, 3);
  const WORN = 0.016; // ≈ 2 mm of lining left
  const makePad = (dir: 1 | -1) => {
    const g = new THREE.Group();
    const face = new THREE.Mesh(extrude(padShape, [], { depth: WORN, bevel: 0.004, segments: 1 }), padFaceMat);
    const back = new THREE.Mesh(extrude(backShape, [], { depth: 0.032, bevel: 0.006, segments: 2 }), backingMat);
    if (dir === 1) {
      face.position.z = 0.142;
      back.position.z = 0.142 + WORN + 0.004;
    } else {
      face.position.z = -0.142 - WORN;
      back.position.z = -0.142 - WORN - 0.036;
    }
    g.add(face, back);
    return shadowy(g);
  };
  const padOut = makePad(1);
  const padIn = makePad(-1);
  corner.add(padOut, padIn);

  const padAnchor = new THREE.Object3D();
  padAnchor.position.set(Math.cos(CAL_A) * 0.84, Math.sin(CAL_A) * 0.84, 0.2);
  padOut.add(padAnchor);
  const rotorAnchor = new THREE.Object3D();
  rotorAnchor.position.set(Math.cos(4.0) * 0.99, Math.sin(4.0) * 0.99, 0.14);
  corner.add(rotorAnchor);
  const caliperAnchor = new THREE.Object3D();
  caliperAnchor.position.set(Math.cos(CAL_A + 0.25) * 1.17, Math.sin(CAL_A + 0.25) * 1.17, 0.36);
  caliper.add(caliperAnchor);

  // the whole corner, turned three-quarters to the camera
  const rig = new THREE.Group();
  rig.add(corner);
  scene.add(rig);
  const BASE = { yaw: -0.62, pitch: 0.1, roll: 0.02 };

  await breathe();

  // ── Sparks (streaks) and drifting embers ──
  const SPARKS = 200;
  const sp = {
    pos: new Float32Array(SPARKS * 3),
    vel: new Float32Array(SPARKS * 3),
    life: new Float32Array(SPARKS),
    max: new Float32Array(SPARKS),
    next: 0,
  };
  const sparkGeo = new THREE.BufferGeometry();
  const sparkPos = new Float32Array(SPARKS * 6);
  const sparkCol = new Float32Array(SPARKS * 6);
  sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3).setUsage(THREE.DynamicDrawUsage));
  sparkGeo.setAttribute("color", new THREE.BufferAttribute(sparkCol, 3).setUsage(THREE.DynamicDrawUsage));
  const sparks = new THREE.LineSegments(sparkGeo, new THREE.LineBasicMaterial({ vertexColors: true, ...ADD }));
  sparks.frustumCulled = false;
  scene.add(sparks);
  // hot heads on the streaks: lines are a pixel wide, these carry the brightness
  const headGeo = new THREE.BufferGeometry();
  const headPos = new Float32Array(SPARKS * 3);
  const headCol = new Float32Array(SPARKS * 3);
  headGeo.setAttribute("position", new THREE.BufferAttribute(headPos, 3).setUsage(THREE.DynamicDrawUsage));
  headGeo.setAttribute("color", new THREE.BufferAttribute(headCol, 3).setUsage(THREE.DynamicDrawUsage));
  const headMat = new THREE.ShaderMaterial({
    ...ADD,
    vertexColors: true,
    uniforms: { uScale: { value: 300 } },
    vertexShader: /* glsl */ `uniform float uScale; varying vec3 vC;
      void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = max(1.5, uScale * 0.012 / -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `varying vec3 vC;
      void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.05, d); gl_FragColor = vec4(vC * a, 1.0); }`,
  });
  const heads = new THREE.Points(headGeo, headMat);
  heads.frustumCulled = false;
  scene.add(heads);

  const EMBERS = 46;
  const emberRand = (() => {
    let s = 91;
    return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  })();
  const emberSeed = new Float32Array(EMBERS * 4);
  const emberPos = new Float32Array(EMBERS * 3);
  for (let i = 0; i < EMBERS; i++) {
    emberSeed.set([emberRand() * 9 - 3.2, emberRand() * 6 - 3, emberRand() * 5 - 3, emberRand()], i * 4);
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute("position", new THREE.BufferAttribute(emberPos, 3).setUsage(THREE.DynamicDrawUsage));
  emberGeo.setAttribute("seed", new THREE.BufferAttribute(emberSeed, 4));
  const emberMat = new THREE.ShaderMaterial({
    ...ADD,
    uniforms: { uTime: { value: 0 }, uScale: { value: 300 }, uFade: { value: 1 } },
    vertexShader: /* glsl */ `attribute vec4 seed; uniform float uTime; uniform float uScale; varying float vA;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float flick = 0.55 + 0.45 * sin(uTime * (2.0 + seed.w * 3.0) + seed.w * 40.0);
        vA = flick * (0.35 + seed.w * 0.65);
        gl_PointSize = uScale * (0.018 + seed.w * 0.03) / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `uniform float uFade; varying float vA;
      void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); float a = smoothstep(0.5, 0.0, d); a *= a;
        gl_FragColor = vec4(vec3(1.0, 0.52, 0.2) * a * vA * uFade, 1.0); }`,
  });
  const embers = new THREE.Points(emberGeo, emberMat);
  embers.frustumCulled = false;
  scene.add(embers);

  // ── State ──
  const state = {
    progress: 0,
    shown: 0, // eased progress
    pointer: new THREE.Vector2(),
    tilt: new THREE.Vector2(),
    visible: true,
    t0: -1, // intro start (s)
    angle: 0.0,
    heat: 0,
    view: "desktop" as "desktop" | "phone",
    stillFrame: false,
  };
  const clock = { getElapsedTime: () => performance.now() / 1000 };
  let raf = 0;
  let firstFrame = false;
  let lastT = 0;
  let gone = false;
  let started = false; // nothing draws in the loop until warm() is done
  let chained = false; // this frame was asked for by the previous one

  const size = { w: 1, h: 1 };
  function resize() {
    const ratio = dpr();
    size.w = canvas.clientWidth || 1;
    size.h = canvas.clientHeight || 1;
    renderer.setPixelRatio(ratio);
    renderer.setSize(size.w, size.h, false);
    emberMat.uniforms.uScale.value = size.h * ratio * 0.9;
    headMat.uniforms.uScale.value = size.h * ratio * 0.9;
    kick();
  }

  // The stills frame: `cover`-crop the 16:9 reference frame into the canvas, and put the focus point
  // (the optical axis) at a chosen spot of that frame.
  const tmpFocus = new THREE.Vector3();
  function frame(focus: THREE.Vector3, at: { x: number; y: number }, dist: number) {
    const rw = Math.max(size.w, (size.h * REF.w) / REF.h);
    const rh = (rw * REF.h) / REF.w;
    const rx = (size.w - rw) * REF.x;
    const ry = (size.h - rh) * REF.y;
    camera.aspect = rw / rh;
    camera.position.set(focus.x, focus.y + dist * 0.05, focus.z + dist);
    camera.lookAt(focus);
    camera.setViewOffset(rw, rh, rw / 2 - (rx + at.x * rw), rh / 2 - (ry + at.y * rh), size.w, size.h);
    camera.updateProjectionMatrix();
  }

  const padWorld = new THREE.Vector3();
  function pose(dt: number, now: number) {
    // eased scroll + pointer
    const k = 1 - Math.exp(-dt * 7);
    state.shown += (state.progress - state.shown) * k;
    state.tilt.lerp(state.pointer, 1 - Math.exp(-dt * 3.2));
    const p = state.shown;
    const e = easeInOut(smooth(0.06, 0.62, p)); // explode
    const c = easeInOut(smooth(0.04, 0.9, p)); // camera push

    const u = new THREE.Vector3(Math.cos(CAL_A), Math.sin(CAL_A), 0);
    caliper.position.copy(u).multiplyScalar(0.82 * e).add(new THREE.Vector3(0, 0, 0.3 * e));
    padOut.position.copy(u).multiplyScalar(0.1 * e).add(new THREE.Vector3(0, 0, 1.2 * e));
    padIn.position.copy(u).multiplyScalar(0.22 * e).add(new THREE.Vector3(0, 0, -0.55 * e));
    // the outer pad turns over on its way out, so its worn lining faces the camera
    padOut.quaternion.setFromAxisAngle(u, -2.5 * e);

    // idle float, pointer tilt, and a turn toward the camera as it comes apart
    const bob = state.stillFrame ? 0 : Math.sin(now * 0.7) * 0.012;
    rig.rotation.set(BASE.pitch + state.tilt.y * 0.07 + bob, BASE.yaw + 0.22 * c + state.tilt.x * 0.13, BASE.roll);
    rig.position.y = bob * 2;
    spin.rotation.z = state.angle;
    rig.updateMatrixWorld(true);

    if (state.view === "phone") {
      frame(new THREE.Vector3(0.05, 0.05, 0), PHONE, PHONE.dist);
      return;
    }
    padAnchor.getWorldPosition(padWorld);
    tmpFocus.set(0, 0, 0).lerp(padWorld, c);
    frame(tmpFocus, { x: AT_REST.x + (FRAMED.x - AT_REST.x) * c, y: AT_REST.y + (FRAMED.y - AT_REST.y) * c }, AT_REST.dist + (FRAMED.dist - AT_REST.dist) * c);
  }

  // ── Intro: spinning → caliper bites → sparks, stop → glow → cools ──
  const SPIN0 = -15; // rad/s, clockwise seen from outboard
  const tmpV = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  function introStep(t: number, dt: number) {
    if (t < 0) return 0;
    const brake = smooth(0.25, 2.3, t);
    const w = SPIN0 * (1 - brake);
    state.angle += w * dt;
    // heat builds while braking, then cools slowly
    const heatUp = smooth(0.35, 1.5, t);
    const cool = t > 1.7 ? Math.exp(-(t - 1.7) / 1.5) : 1;
    state.heat = heatUp * cool;
    // caliper chatter while it bites
    const chatter = t > 0.3 && t < 2.2 ? (1 - brake) * 0.006 : 0;
    calBody.position.x = (Math.random() - 0.5) * chatter;
    calBody.position.y = (Math.random() - 0.5) * chatter;
    // sparks off the trailing edge of the pads
    if (t > 0.32 && t < 2.0) {
      const rate = 220 * Math.abs(w / SPIN0);
      let n = rate * dt + Math.random();
      while (n-- >= 1) emitSpark(Math.abs(w));
    }
    return w;
  }
  function emitSpark(speed: number) {
    const i = sp.next;
    sp.next = (sp.next + 1) % SPARKS;
    const a = CAL_A - 0.62 - Math.random() * 0.12;
    const r = 0.9 + Math.random() * 0.12;
    tmpV.set(Math.cos(a) * r, Math.sin(a) * r, 0.16 * (Math.random() > 0.5 ? 1 : -1));
    corner.localToWorld(tmpV);
    // clockwise: the rim moves along (sin a, -cos a)
    tangent.set(Math.sin(a), -Math.cos(a), (Math.random() - 0.3) * 0.5).transformDirection(corner.matrixWorld);
    const v = (0.25 + Math.random() * 0.45) * speed * 0.55 + 1.2;
    sp.pos.set([tmpV.x, tmpV.y, tmpV.z], i * 3);
    sp.vel.set([tangent.x * v + (Math.random() - 0.5) * 0.9, tangent.y * v + (Math.random() - 0.5) * 0.9, tangent.z * v], i * 3);
    sp.max[i] = sp.life[i] = 0.35 + Math.random() * 0.6;
  }
  function stepSparks(dt: number) {
    let any = false;
    for (let i = 0; i < SPARKS; i++) {
      const o = i * 6;
      if (sp.life[i] <= 0) {
        sparkPos.fill(0, o, o + 6);
        sparkCol.fill(0, o, o + 6);
        headCol.fill(0, i * 3, i * 3 + 3);
        continue;
      }
      any = true;
      sp.life[i] -= dt;
      const j = i * 3;
      sp.vel[j + 1] -= 7.5 * dt;
      sp.vel[j] *= 1 - 0.6 * dt;
      sp.vel[j + 2] *= 1 - 0.6 * dt;
      sp.pos[j] += sp.vel[j] * dt;
      sp.pos[j + 1] += sp.vel[j + 1] * dt;
      sp.pos[j + 2] += sp.vel[j + 2] * dt;
      const f = Math.max(0, sp.life[i] / sp.max[i]);
      const len = 0.035;
      sparkPos.set([sp.pos[j], sp.pos[j + 1], sp.pos[j + 2], sp.pos[j] - sp.vel[j] * len, sp.pos[j + 1] - sp.vel[j + 1] * len, sp.pos[j + 2] - sp.vel[j + 2] * len], o);
      const hot = f * 1.6;
      sparkCol.set([hot, hot * 0.78, hot * 0.45, hot * 0.6, hot * 0.18, 0.02], o);
      headPos.set([sp.pos[j], sp.pos[j + 1], sp.pos[j + 2]], i * 3);
      headCol.set([f, f * 0.7, f * 0.35], i * 3);
    }
    sparkGeo.attributes.position.needsUpdate = true;
    sparkGeo.attributes.color.needsUpdate = true;
    headGeo.attributes.position.needsUpdate = true;
    headGeo.attributes.color.needsUpdate = true;
    return any;
  }

  const HOT = new THREE.Color("#ffa060");
  const MID = new THREE.Color("#ff4a0c");
  const LOW = new THREE.Color("#7a1404");
  function applyHeat() {
    const h = state.heat;
    const col = h > 0.5 ? MID.clone().lerp(HOT, (h - 0.5) * 2) : LOW.clone().lerp(MID, h * 2);
    rotorMat.emissive.copy(col);
    rotorMat.emissiveIntensity = 2.6 * Math.pow(h, 1.4);
    glowMat.uniforms.uHeat.value = Math.pow(h, 1.2);
    glowMat.uniforms.uColor.value.copy(col);
  }

  function stepEmbers(now: number) {
    emberMat.uniforms.uTime.value = now;
    for (let i = 0; i < EMBERS; i++) {
      const s = i * 4;
      const sx = emberSeed[s];
      const sy = emberSeed[s + 1];
      const sz = emberSeed[s + 2];
      const w = emberSeed[s + 3];
      const rise = ((sy + 3 + now * (0.1 + w * 0.12)) % 6) - 3;
      emberPos[i * 3] = sx + Math.sin(now * 0.4 + w * 20) * 0.25;
      emberPos[i * 3 + 1] = rise;
      emberPos[i * 3 + 2] = sz + Math.cos(now * 0.3 + w * 13) * 0.2;
    }
    emberGeo.attributes.position.needsUpdate = true;
  }

  function render() {
    renderer.render(scene, camera);
    if (!firstFrame) {
      firstFrame = true;
      canvas.dataset.ready = "true";
    }
  }

  function loop(ts: number) {
    raf = 0;
    const since = performance.now();
    const wasChained = chained;
    chained = false;
    if (!state.visible || document.hidden) return;
    const now = clock.getElapsedTime();
    const dt = Math.min(0.05, now - lastT);
    lastT = now;
    introStep(state.t0 < 0 ? -1 : now - state.t0, dt);
    applyHeat();
    stepSparks(dt);
    stepEmbers(now);
    emberMat.uniforms.uFade.value = 1 - 0.6 * state.shown;
    pose(dt, now);
    render();
    opts.onFrame?.(ts, wasChained, since);
    chained = true;
    raf = requestAnimationFrame(loop);
  }
  function kick() {
    if (!raf && started && state.visible && !state.stillFrame && !document.hidden) {
      lastT = clock.getElapsedTime();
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

  const projected = (o: THREE.Object3D) => {
    o.getWorldPosition(tmpV);
    tmpV.project(camera);
    return { x: (tmpV.x * 0.5 + 0.5) * size.w, y: (-tmpV.y * 0.5 + 0.5) * size.h };
  };

  resize();
  state.angle = 0.4;
  pose(0, 0);

  return {
    setProgress(p) {
      state.progress = clamp01(p);
      kick();
    },
    setPointer(x, y) {
      state.pointer.set(Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y)));
      kick();
    },
    setVisible(v) {
      state.visible = v;
      if (v) kick();
    },
    resize,
    async warm() {
      await warmUp(renderer, scene, camera, () => gone);
      if (gone) return;
      started = true;
      kick();
    },
    intro() {
      state.t0 = clock.getElapsedTime();
      kick();
    },
    still(view) {
      state.stillFrame = true;
      state.view = view;
      state.heat = 0;
      state.angle = 0.4;
      embers.visible = false;
      sparks.visible = false;
      heads.visible = false;
      applyHeat();
      pose(1, 0);
      render();
    },
    anchors: () => ({ caliper: projected(caliperAnchor), stud: projected(studTips[0]), pad: projected(padAnchor), rotor: projected(rotorAnchor) }),
    dispose() {
      cancelAnimationFrame(raf);
      state.visible = false;
      document.removeEventListener("visibilitychange", onTab);
      gone = true;
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
      for (const mat of [rotorMat, castMat, hatMat, hubMat, studMat, caliperMat, padFaceMat, backingMat, boltMat, labelMat, glowMat, emberMat, headMat, sparks.material as THREE.Material]) mat.dispose();
      for (const t of Object.values(tex)) t.dispose();
      labelTex?.dispose();
      env.dispose();
      renderer.dispose();
    },
  };
}
