import * as THREE from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Geometry and procedural textures for the hero's brake corner, all built from primitives:
 * no model file. Units: the rotor's radius is 1 (a 330 mm disc, so 1 unit ≈ 165 mm).
 */

export const TAU = Math.PI * 2;

/** A closed outline resampled at even spacing, then smoothed: sharp corners come out rounded. */
export function rounded(pts: THREE.Vector2[], spacing: number, passes: number, window = 3): THREE.Vector2[] {
  const even: THREE.Vector2[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const n = Math.max(1, Math.ceil(a.distanceTo(b) / spacing));
    for (let k = 0; k < n; k++) even.push(new THREE.Vector2().lerpVectors(a, b, k / n));
  }
  let cur = even;
  for (let p = 0; p < passes; p++) {
    cur = cur.map((_, i) => {
      const acc = new THREE.Vector2();
      for (let k = -window; k <= window; k++) acc.add(cur[(i + k + cur.length) % cur.length]);
      return acc.multiplyScalar(1 / (window * 2 + 1));
    });
  }
  return cur;
}

export function circle(cx: number, cy: number, r: number, n: number, reverse = false): THREE.Vector2[] {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i < n; i++) {
    const a = ((reverse ? -i : i) / n) * TAU;
    pts.push(new THREE.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
  }
  return pts;
}

/** An annular sector (counter-clockwise), the shape of a caliper or a pad seen face-on. */
export function sector(r0: number, r1: number, a0: number, a1: number, n = 48): THREE.Vector2[] {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    pts.push(new THREE.Vector2(Math.cos(a) * r1, Math.sin(a) * r1));
  }
  for (let i = n; i >= 0; i--) {
    const a = a0 + ((a1 - a0) * i) / n;
    pts.push(new THREE.Vector2(Math.cos(a) * r0, Math.sin(a) * r0));
  }
  return pts;
}

type Extrude = { depth: number; bevel?: number; bevelSize?: number; segments?: number; crease?: number };

/** Extrudes an outline (with holes) along +z from 0 and smooths its normals up to a crease angle. */
export function extrude(outline: THREE.Vector2[], holes: THREE.Vector2[][], o: Extrude) {
  const shape = new THREE.Shape(outline);
  for (const h of holes) shape.holes.push(new THREE.Path(h));
  const bevel = o.bevel ?? 0;
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: o.depth,
    steps: 1,
    curveSegments: 1,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: o.bevelSize ?? bevel,
    bevelOffset: 0,
    bevelSegments: o.segments ?? 3,
  });
  const out = toCreasedNormals(g, o.crease ?? 0.9);
  g.dispose();
  // Flat faces keep their own normal: smoothing from the bevel would streak across earcut's long triangles.
  const pos = out.attributes.position;
  const nor = out.attributes.normal;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1).sub(a);
    c.fromBufferAttribute(pos, i + 2).sub(a);
    const n = b.cross(c).normalize();
    if (Math.abs(n.z) > 0.9999) for (let k = 0; k < 3; k++) nor.setXYZ(i + k, 0, 0, Math.sign(n.z));
  }
  return out;
}

/** A lathe profile [r, z] turned around the z axis. */
export function lathe(profile: [number, number][], segments = 48) {
  const g = new THREE.LatheGeometry(
    profile.map(([r, z]) => new THREE.Vector2(r, z)),
    segments,
  );
  g.rotateX(Math.PI / 2);
  return g;
}

/** Drilled holes: three staggered rows, in diagonal groups the way performance rotors are drilled. */
export function drillHoles(n = 12) {
  const holes: THREE.Vector2[][] = [];
  const rows = [0.76, 0.845, 0.93];
  for (let k = 0; k < n; k++) {
    rows.forEach((r, j) => {
      const a = (k / n) * TAU + j * 0.085;
      holes.push(circle(Math.cos(a) * r, Math.sin(a) * r, 0.026, 18, true));
    });
  }
  return holes;
}

// ── Procedural textures (canvas). The rotor's caps carry UVs equal to their x, y in [-1, 1]. ──

const canvas = (size: number) => {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return c;
};

function capTexture(c: HTMLCanvasElement, srgb: boolean) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.repeat.set(0.5, 0.5);
  t.offset.set(0.5, 0.5);
  t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Seeded noise so the stills and the live scene match. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Colour of a rotor face: machined steel with the lathe's concentric marks across the pad track,
 * a darker cast rim and hub band, and a faint heat-tint (straw → bronze → blue) where the track
 * meets the hat, the colours a disc picks up after a hard stop.
 */
export function rotorColorMap(size = 1024) {
  const c = canvas(size);
  const g = c.getContext("2d")!;
  const R = size / 2;
  const rand = rng(7);
  g.fillStyle = "#6c6c6f";
  g.fillRect(0, 0, size, size);
  const ring = (r0: number, r1: number, color: string) => {
    g.beginPath();
    g.arc(R, R, r1 * R, 0, TAU);
    g.arc(R, R, r0 * R, 0, TAU, true);
    g.fillStyle = color;
    g.fill();
  };
  ring(0.69, 0.985, "#a4a4a7");
  // lathe marks
  for (let i = 0; i < 520; i++) {
    const r = 0.69 + rand() * 0.295;
    const v = 120 + Math.floor(rand() * 70);
    g.strokeStyle = `rgba(${v},${v},${v + 3},${0.18 + rand() * 0.3})`;
    g.lineWidth = 0.6 + rand() * 1.4;
    g.beginPath();
    g.arc(R, R, r * R, 0, TAU);
    g.stroke();
  }
  // heat tint band on the inner edge of the track
  const tint = g.createRadialGradient(R, R, 0.6 * R, R, R, 0.8 * R);
  tint.addColorStop(0, "rgba(47,93,155,0)");
  tint.addColorStop(0.32, "rgba(47,93,155,0.22)");
  tint.addColorStop(0.5, "rgba(107,76,138,0.2)");
  tint.addColorStop(0.68, "rgba(180,106,60,0.2)");
  tint.addColorStop(0.86, "rgba(217,178,95,0.16)");
  tint.addColorStop(1, "rgba(217,178,95,0)");
  g.fillStyle = tint;
  g.beginPath();
  g.arc(R, R, 0.8 * R, 0, TAU);
  g.arc(R, R, 0.6 * R, 0, TAU, true);
  g.fill();
  ring(0.985, 1.01, "#5b5b5d");
  return capTexture(c, true);
}

/** Roughness (green channel): the pad track polished, the cast rim and hub band rough. */
export function rotorRoughMap(size = 512) {
  const c = canvas(size);
  const g = c.getContext("2d")!;
  const R = size / 2;
  const rand = rng(11);
  g.fillStyle = "rgb(0,150,0)";
  g.fillRect(0, 0, size, size);
  g.beginPath();
  g.arc(R, R, 0.985 * R, 0, TAU);
  g.arc(R, R, 0.69 * R, 0, TAU, true);
  g.fillStyle = "rgb(0,62,0)";
  g.fill();
  for (let i = 0; i < 260; i++) {
    const r = 0.69 + rand() * 0.295;
    const v = 40 + Math.floor(rand() * 60);
    g.strokeStyle = `rgba(0,${v},0,0.5)`;
    g.lineWidth = 0.8 + rand();
    g.beginPath();
    g.arc(R, R, r * R, 0, TAU);
    g.stroke();
  }
  return capTexture(c, false);
}

/** Anisotropy direction: tangent to circles around the centre, so highlights run round the disc. */
export function concentricAnisoMap(size = 256) {
  const c = canvas(size);
  const g = c.getContext("2d")!;
  const img = g.createImageData(size, size);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = (i + 0.5) / size - 0.5;
      // canvas rows run top to bottom, UV v runs bottom to top
      const y = 0.5 - (j + 0.5) / size;
      const l = Math.hypot(x, y) || 1;
      const k = (j * size + i) * 4;
      img.data[k] = (-y / l) * 127.5 + 127.5;
      img.data[k + 1] = (x / l) * 127.5 + 127.5;
      img.data[k + 2] = 255;
      img.data[k + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = capTexture(c, false);
  t.anisotropy = 1;
  return t;
}

/** Where the pads have heated the disc: a soft band across the track, for the emissive glow. */
export function heatMask(size = 256) {
  const c = canvas(size);
  const g = c.getContext("2d")!;
  const R = size / 2;
  const grad = g.createRadialGradient(R, R, 0.66 * R, R, R, 1.0 * R);
  grad.addColorStop(0, "#000");
  grad.addColorStop(0.2, "#666");
  grad.addColorStop(0.55, "#fff");
  grad.addColorStop(0.85, "#bbb");
  grad.addColorStop(1, "#000");
  g.fillStyle = "#000";
  g.fillRect(0, 0, size, size);
  g.fillStyle = grad;
  g.beginPath();
  g.arc(R, R, R, 0, TAU);
  g.fill();
  return capTexture(c, true);
}

/** Pad friction material: dark, coarse, flecked. */
export function padMap(size = 256) {
  const c = canvas(size);
  const g = c.getContext("2d")!;
  const rand = rng(23);
  g.fillStyle = "#2b2826";
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 2600; i++) {
    const v = 30 + Math.floor(rand() * 70);
    g.fillStyle = `rgba(${v + 8},${v + 4},${v},${0.3 + rand() * 0.5})`;
    g.fillRect(rand() * size, rand() * size, 1 + rand() * 2, 1 + rand() * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  return t;
}

/**
 * Lettering painted round the caliper, the way performance calipers carry a name: a transparent
 * texture for a square decal `extent` units wide, centred on the disc's axis, text along an arc.
 */
export function arcLabel(text: string, radius: number, centre: number, maxSpan: number, height: number, extent: number, font: string) {
  const size = 2048;
  const c = canvas(size);
  const g = c.getContext("2d")!;
  const s = size / extent;
  let px = Math.round(height * s);
  g.font = `800 ${px}px ${font}`;
  const track = px * 0.08;
  const widthOf = () => [...text].reduce((w, ch) => w + g.measureText(ch).width + track, -track);
  // shrink to fit the arc
  while (widthOf() / (radius * s) > maxSpan && px > 8) {
    px -= 2;
    g.font = `800 ${px}px ${font}`;
  }
  const total = widthOf() / (radius * s);
  let a = centre + total / 2;
  g.fillStyle = "#f4f1ea";
  g.textBaseline = "middle";
  g.textAlign = "center";
  for (const ch of text) {
    const w = (g.measureText(ch).width + track) / (radius * s);
    const mid = a - (g.measureText(ch).width / (radius * s)) / 2;
    g.save();
    g.translate(size / 2 + Math.cos(mid) * radius * s, size / 2 - Math.sin(mid) * radius * s);
    g.rotate(Math.PI / 2 - mid);
    g.fillText(ch, 0, 0);
    g.restore();
    a -= w;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
