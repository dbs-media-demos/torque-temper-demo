/* Desktop only (canvas 2D, no three.js): created inside an effect once the `desk` query matches. */

/** Where the disc sits, in CSS pixels of the canvas. */
export type DiscGeo = { cx: number; cy: number; r: number };

export type BrakeDisc = {
  /** Spin down from a road test and cool through the temper colours. */
  intro(): void;
  /** The cooled, still disc, drawn once (reduced motion). */
  rest(): void;
  /** Pointer over the hero, -1…1: the disc turns a few degrees after it. */
  setPointer(x: number, y: number): void;
  /** The desktop scroll scene, 0…1: the disc rolls on. */
  setProgress(p: number): void;
  setVisible(v: boolean): void;
  resize(): void;
  geo(): DiscGeo;
  dispose(): void;
};

type Opts = {
  /** Lettered on the caliper ("" = plain). */
  label: string;
  font: string;
  layout: (w: number, h: number) => DiscGeo;
  /** Every drawn frame: heat 1 → 0 and seconds since the intro started. */
  onTick?: (heat: number, t: number) => void;
};

const TAU = Math.PI * 2;
/** Spin-down: stops after STOP s, exactly TURNS turns later, so the baked light sits where it was drawn. */
const STOP = 2.8;
const TURNS = 6;
const W0 = (TURNS * TAU * 3) / STOP;
/** The caliper's centre angle (clockwise from 3 o'clock) and half its span. */
const CAL = -0.82;
const SPAN = 0.37;
/** The scroll push-in: how far, and where the caliper ends up (fractions of the canvas, the viewfinder's middle). */
const ZOOM = 0.55;
const FOCUS: [number, number] = [0.655, 0.46];

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
/** A seeded random, so the disc looks the same on every visit. */
const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

type Spark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
};

export function createBrakeDisc(canvas: HTMLCanvasElement, opts: Opts): BrakeDisc {
  const ctx = canvas.getContext("2d", { alpha: true })!;
  let dpr = 1;
  let W = 0;
  let H = 0;
  let g: DiscGeo = { cx: 0, cy: 0, r: 1 };
  // baked layers
  let tex: HTMLCanvasElement; // the turning disc
  let sheen: HTMLCanvasElement; // lathe-turned highlights (they stay put while it turns)
  let tint: HTMLCanvasElement; // temper colours on the friction ring
  let cal: HTMLCanvasElement; // the caliper with its shadow

  // state
  let angle = 0;
  let omega = 0;
  let heat = 0;
  let t0 = -1;
  let tNow = 0;
  let introOn = false;
  let progress = 0;
  let pTarget = 0;
  let pAngle = 0;
  let pY = 0;
  let pYTarget = 0;
  let visible = true;
  let raf = 0;
  let last = 0;
  let disposed = false;
  const sparks: Spark[] = [];
  const rand = rng(7);

  // Layers are baked sharper than the screen, so the scroll push-in stays crisp.
  let bake = 1;
  const layer = (size: number) => {
    const c = document.createElement("canvas");
    c.width = c.height = Math.ceil(size * bake);
    const x = c.getContext("2d")!;
    x.scale(bake, bake);
    return [c, x] as const;
  };

  /** Disc, hub and studs, centred in a 2.2r square. */
  function bakeDisc() {
    const r = g.r;
    const S = r * 2.2;
    const [c, x] = layer(S);
    const o = S / 2;
    x.translate(o, o);
    const R = rng(11);

    // friction ring: machined grey steel
    const ring = x.createRadialGradient(0, 0, r * 0.55, 0, 0, r);
    ring.addColorStop(0, "#4b4d50");
    ring.addColorStop(0.18, "#6d6f72");
    ring.addColorStop(0.62, "#77797c");
    ring.addColorStop(0.94, "#646669");
    ring.addColorStop(1, "#3c3e41");
    x.beginPath();
    x.arc(0, 0, r, 0, TAU);
    x.fillStyle = ring;
    x.fill();
    // lathe grooves
    for (let i = 0; i < 220; i++) {
      const rr = r * (0.585 + R() * 0.405);
      x.beginPath();
      x.arc(0, 0, rr, 0, TAU);
      x.lineWidth = 0.4 + R() * 1.1;
      x.strokeStyle = R() > 0.5 ? `rgba(255,255,255,${0.02 + R() * 0.05})` : `rgba(0,0,0,${0.04 + R() * 0.09})`;
      x.stroke();
    }
    // the band the pads have worn bright
    const wear = x.createRadialGradient(0, 0, r * 0.62, 0, 0, r * 0.97);
    wear.addColorStop(0, "rgba(255,255,255,0)");
    wear.addColorStop(0.15, "rgba(255,255,255,0.07)");
    wear.addColorStop(0.85, "rgba(255,255,255,0.07)");
    wear.addColorStop(1, "rgba(255,255,255,0)");
    x.beginPath();
    x.arc(0, 0, r * 0.97, 0, TAU);
    x.arc(0, 0, r * 0.62, 0, TAU, true);
    x.fillStyle = wear;
    x.fill();

    // slots: twelve shallow curved grooves
    x.lineCap = "round";
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU + 0.26;
      x.beginPath();
      for (let s = 0; s <= 16; s++) {
        const f = s / 16;
        const rr = r * (0.64 + f * 0.31);
        const aa = a + f * 0.42;
        if (s === 0) x.moveTo(Math.cos(aa) * rr, Math.sin(aa) * rr);
        else x.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr);
      }
      x.lineWidth = r * 0.016;
      x.strokeStyle = "rgba(14,15,17,0.78)";
      x.stroke();
      x.lineWidth = r * 0.004;
      x.strokeStyle = "rgba(255,255,255,0.16)";
      x.save();
      x.translate(-r * 0.004, -r * 0.005);
      x.stroke();
      x.restore();
    }

    // cross-drilled holes: three per row, twelve rows
    const hr = r * 0.026;
    for (let k = 0; k < 12; k++) {
      for (let j = 0; j < 3; j++) {
        const a = (k / 12) * TAU - 0.02 + j * 0.095;
        const rr = r * (0.68 + j * 0.1);
        const hx = Math.cos(a) * rr;
        const hy = Math.sin(a) * rr;
        // chamfer, lit from the top left
        const ch = x.createLinearGradient(hx - hr * 1.5, hy - hr * 1.5, hx + hr * 1.5, hy + hr * 1.5);
        ch.addColorStop(0, "#b9babc");
        ch.addColorStop(0.5, "#5a5c5f");
        ch.addColorStop(1, "#2a2b2e");
        x.beginPath();
        x.arc(hx, hy, hr * 1.42, 0, TAU);
        x.fillStyle = ch;
        x.fill();
        // the bore: a vent vane glints deep inside
        const bore = x.createRadialGradient(hx + hr * 0.3, hy + hr * 0.3, 0, hx, hy, hr);
        bore.addColorStop(0, "#2b2420");
        bore.addColorStop(0.55, "#0c0c0d");
        bore.addColorStop(1, "#050506");
        x.beginPath();
        x.arc(hx, hy, hr, 0, TAU);
        x.fillStyle = bore;
        x.fill();
      }
    }

    // outer edge: chamfer light, then the dark lip
    x.beginPath();
    x.arc(0, 0, r - r * 0.006, 0, TAU);
    x.lineWidth = r * 0.012;
    x.strokeStyle = "rgba(255,255,255,0.18)";
    x.stroke();
    x.beginPath();
    x.arc(0, 0, r - 0.5, 0, TAU);
    x.lineWidth = 1.2;
    x.strokeStyle = "rgba(0,0,0,0.6)";
    x.stroke();

    // the gap between the friction ring and the hat, in shadow
    const gap = x.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 0.6);
    gap.addColorStop(0, "#151618");
    gap.addColorStop(0.55, "#1d1e21");
    gap.addColorStop(1, "rgba(29,30,33,0)");
    x.beginPath();
    x.arc(0, 0, r * 0.6, 0, TAU);
    x.fillStyle = gap;
    x.fill();

    // the hat: cast iron, a rougher grey
    const hat = x.createRadialGradient(-r * 0.12, -r * 0.14, r * 0.05, 0, 0, r * 0.5);
    hat.addColorStop(0, "#5f6164");
    hat.addColorStop(1, "#3d3f42");
    x.beginPath();
    x.arc(0, 0, r * 0.5, 0, TAU);
    x.fillStyle = hat;
    x.fill();
    for (let i = 0; i < 900; i++) {
      const a = R() * TAU;
      const rr = Math.sqrt(R()) * r * 0.49;
      x.fillStyle = R() > 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.09)";
      x.fillRect(Math.cos(a) * rr, Math.sin(a) * rr, 1.2, 1.2);
    }
    x.beginPath();
    x.arc(0, 0, r * 0.5, 0, TAU);
    x.lineWidth = r * 0.008;
    x.strokeStyle = "rgba(255,255,255,0.22)";
    x.stroke();

    // hub flange, machined
    const hub = x.createRadialGradient(-r * 0.08, -r * 0.1, 0, 0, 0, r * 0.31);
    hub.addColorStop(0, "#56585b");
    hub.addColorStop(0.8, "#2f3134");
    hub.addColorStop(1, "#202124");
    x.beginPath();
    x.arc(0, 0, r * 0.31, 0, TAU);
    x.fillStyle = hub;
    x.fill();
    for (let i = 0; i < 26; i++) {
      x.beginPath();
      x.arc(0, 0, r * (0.13 + R() * 0.17), 0, TAU);
      x.lineWidth = 0.6;
      x.strokeStyle = `rgba(255,255,255,${0.03 + R() * 0.05})`;
      x.stroke();
    }
    x.beginPath();
    x.arc(0, 0, r * 0.31, 0, TAU);
    x.lineWidth = r * 0.006;
    x.strokeStyle = "rgba(255,255,255,0.25)";
    x.stroke();

    // centre bore and the axle nut
    const bore = x.createRadialGradient(r * 0.02, r * 0.02, 0, 0, 0, r * 0.12);
    bore.addColorStop(0, "#1a1b1d");
    bore.addColorStop(1, "#060607");
    x.beginPath();
    x.arc(0, 0, r * 0.12, 0, TAU);
    x.fillStyle = bore;
    x.fill();
    x.beginPath();
    x.arc(0, 0, r * 0.12, 0, TAU);
    x.lineWidth = r * 0.008;
    x.strokeStyle = "rgba(220,222,225,0.45)";
    x.stroke();
    x.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + Math.PI / 6;
      x.lineTo(Math.cos(a) * r * 0.075, Math.sin(a) * r * 0.075);
    }
    x.closePath();
    const nut = x.createLinearGradient(-r * 0.075, -r * 0.075, r * 0.075, r * 0.075);
    nut.addColorStop(0, "#a5a7aa");
    nut.addColorStop(0.5, "#55575a");
    nut.addColorStop(1, "#232427");
    x.fillStyle = nut;
    x.fill();
    x.beginPath();
    x.arc(0, 0, r * 0.03, 0, TAU);
    x.fillStyle = "#151618";
    x.fill();

    // five wheel studs, end on, threads catching the light
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU - Math.PI / 2;
      const sx = Math.cos(a) * r * 0.215;
      const sy = Math.sin(a) * r * 0.215;
      const sr = r * 0.046;
      x.beginPath();
      x.arc(sx + sr * 0.25, sy + sr * 0.35, sr * 1.15, 0, TAU);
      x.fillStyle = "rgba(0,0,0,0.45)";
      x.fill();
      const st = x.createRadialGradient(sx - sr * 0.35, sy - sr * 0.4, sr * 0.05, sx, sy, sr);
      st.addColorStop(0, "#e6e7e9");
      st.addColorStop(0.45, "#8d8f92");
      st.addColorStop(1, "#2c2d30");
      x.beginPath();
      x.arc(sx, sy, sr, 0, TAU);
      x.fillStyle = st;
      x.fill();
      for (let k = 1; k <= 3; k++) {
        x.beginPath();
        x.arc(sx, sy, sr * (0.28 + k * 0.2), 0, TAU);
        x.lineWidth = 0.7;
        x.strokeStyle = "rgba(20,20,22,0.35)";
        x.stroke();
      }
    }
    tex = c;
  }

  /** Light that doesn't turn with the disc: two anisotropic streaks and a key light from the top left. */
  function bakeSheen() {
    const r = g.r;
    const S = r * 2.2;
    const [c, x] = layer(S);
    x.translate(S / 2, S / 2);
    const cg = x.createConicGradient(-Math.PI * 0.75, 0, 0);
    [
      [0, 0.0],
      [0.035, 0.55],
      [0.08, 0.18],
      [0.14, 0.0],
      [0.47, 0.0],
      [0.52, 0.32],
      [0.58, 0.06],
      [0.66, 0.0],
      [1, 0.0],
    ].forEach(([s, a]) => cg.addColorStop(s, `rgba(255,248,238,${a})`));
    x.beginPath();
    x.arc(0, 0, r * 0.995, 0, TAU);
    x.arc(0, 0, r * 0.58, 0, TAU, true);
    x.fillStyle = cg;
    x.fill();
    const key = x.createRadialGradient(-r * 0.55, -r * 0.6, 0, -r * 0.55, -r * 0.6, r * 1.5);
    key.addColorStop(0, "rgba(255,236,214,0.22)");
    key.addColorStop(1, "rgba(255,236,214,0)");
    x.beginPath();
    x.arc(0, 0, r, 0, TAU);
    x.fillStyle = key;
    x.fill();
    sheen = c;
  }

  /** The temper colours steel takes when it gets hot: straw, bronze, violet, blue. */
  function bakeTint() {
    const r = g.r;
    const S = r * 2.2;
    const [c, x] = layer(S);
    x.translate(S / 2, S / 2);
    const tg = x.createRadialGradient(0, 0, r * 0.58, 0, 0, r);
    tg.addColorStop(0, "rgba(217,178,95,0)");
    tg.addColorStop(0.12, "rgba(217,178,95,0.9)");
    tg.addColorStop(0.38, "rgba(180,106,60,0.9)");
    tg.addColorStop(0.66, "rgba(107,76,138,0.9)");
    tg.addColorStop(0.9, "rgba(47,93,155,0.9)");
    tg.addColorStop(1, "rgba(47,93,155,0)");
    x.beginPath();
    x.arc(0, 0, r, 0, TAU);
    x.arc(0, 0, r * 0.58, 0, TAU, true);
    x.fillStyle = tg;
    x.fill();
    tint = c;
  }

  /** The orange caliper over the top right of the disc, lettered with the shop's name. */
  function bakeCaliper() {
    const r = g.r;
    const S = r * 2.6;
    const [c, x] = layer(S);
    x.translate(S / 2, S / 2);
    const a0 = CAL - SPAN;
    const a1 = CAL + SPAN;
    const ro = r * 1.07;
    const ri = r * 0.6;
    const body = (inset: number) => {
      const o = ro - inset;
      const i = ri + inset;
      const e0 = a0 + inset / r;
      const e1 = a1 - inset / r;
      const k = r * 0.11;
      x.beginPath();
      x.arc(0, 0, o, e0 + k / o, e1 - k / o);
      x.arcTo(Math.cos(e1) * o, Math.sin(e1) * o, Math.cos(e1) * (o + i) * 0.5, Math.sin(e1) * (o + i) * 0.5, k);
      x.arcTo(Math.cos(e1) * i, Math.sin(e1) * i, Math.cos(e1 - k / i) * i, Math.sin(e1 - k / i) * i, k * 0.6);
      x.arc(0, 0, i, e1 - (k * 0.6) / i, e0 + (k * 0.6) / i, true);
      x.arcTo(Math.cos(e0) * i, Math.sin(e0) * i, Math.cos(e0) * (o + i) * 0.5, Math.sin(e0) * (o + i) * 0.5, k * 0.6);
      x.arcTo(Math.cos(e0) * o, Math.sin(e0) * o, Math.cos(e0 + k / o) * o, Math.sin(e0 + k / o) * o, k);
      x.closePath();
    };
    // shadow on the disc
    x.save();
    x.shadowColor = "rgba(0,0,0,0.65)";
    x.shadowBlur = r * 0.09 * bake;
    x.shadowOffsetX = r * 0.03 * bake;
    x.shadowOffsetY = r * 0.06 * bake;
    body(0);
    x.fillStyle = "#7a2405";
    x.fill();
    x.restore();
    // the cast body, lit from the top left
    const mx = Math.cos(CAL) * r * 0.84;
    const my = Math.sin(CAL) * r * 0.84;
    const lg = x.createLinearGradient(mx - r * 0.35, my - r * 0.35, mx + r * 0.3, my + r * 0.3);
    lg.addColorStop(0, "#ff9a5e");
    lg.addColorStop(0.35, "#ff5b1f");
    lg.addColorStop(0.75, "#c9400f");
    lg.addColorStop(1, "#8f2b07");
    body(0);
    x.fillStyle = lg;
    x.fill();
    // the raised face
    const fg = x.createLinearGradient(mx - r * 0.3, my - r * 0.3, mx + r * 0.25, my + r * 0.25);
    fg.addColorStop(0, "#ff8a4c");
    fg.addColorStop(0.5, "#ff6a2c");
    fg.addColorStop(1, "#d8470f");
    body(r * 0.045);
    x.fillStyle = fg;
    x.fill();
    x.save();
    x.clip();
    // a soft inner shadow along the lower edge, as if the face were cast proud of the body
    x.shadowColor = "rgba(110,30,4,0.55)";
    x.shadowBlur = r * 0.05 * bake;
    x.shadowOffsetX = -r * 0.014 * bake;
    x.shadowOffsetY = -r * 0.02 * bake;
    x.lineWidth = r * 0.02;
    x.strokeStyle = "rgba(110,30,4,0.6)";
    x.stroke();
    x.restore();
    x.lineWidth = r * 0.005;
    x.strokeStyle = "rgba(255,214,190,0.4)";
    x.stroke();
    // a specular streak along the outer curve
    x.beginPath();
    x.arc(0, 0, ro - r * 0.075, a0 + 0.1, CAL + 0.05);
    x.lineWidth = r * 0.012;
    x.lineCap = "round";
    x.strokeStyle = "rgba(255,240,228,0.55)";
    x.stroke();
    // two socket-head bolts at the ends
    for (const a of [a0 + 0.08, a1 - 0.08]) {
      const bx = Math.cos(a) * r * 0.83;
      const by = Math.sin(a) * r * 0.83;
      const br = r * 0.026;
      const bg = x.createRadialGradient(bx - br * 0.4, by - br * 0.4, 0, bx, by, br);
      bg.addColorStop(0, "#b9bbbe");
      bg.addColorStop(0.6, "#5d5f62");
      bg.addColorStop(1, "#202124");
      x.beginPath();
      x.arc(bx, by, br, 0, TAU);
      x.fillStyle = bg;
      x.fill();
      x.beginPath();
      for (let i = 0; i < 6; i++) x.lineTo(bx + Math.cos((i / 6) * TAU) * br * 0.45, by + Math.sin((i / 6) * TAU) * br * 0.45);
      x.closePath();
      x.fillStyle = "#121315";
      x.fill();
    }
    // the name, set along the arc
    const label = opts.label.toUpperCase();
    if (label) {
      const rr = r * 0.835;
      const room = (SPAN * 2 - 0.36) * rr;
      let size = r * 0.085;
      x.font = `800 ${size}px ${opts.font}`;
      const spacing = 0.06;
      const width = () => x.measureText(label).width + label.length * size * spacing;
      while (width() > room && size > r * 0.04) {
        size *= 0.94;
        x.font = `800 ${size}px ${opts.font}`;
      }
      let a = CAL - width() / rr / 2;
      x.fillStyle = "rgba(255,246,238,0.94)";
      x.textBaseline = "middle";
      x.textAlign = "left";
      for (const ch of label) {
        const w = x.measureText(ch).width;
        const mid = a + w / 2 / rr;
        x.save();
        x.translate(Math.cos(mid) * rr, Math.sin(mid) * rr);
        x.rotate(mid + Math.PI / 2);
        x.fillText(ch, -w / 2, 0);
        x.restore();
        a += (w + size * spacing) / rr;
      }
    }
    cal = c;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    W = Math.max(1, rect.width);
    H = Math.max(1, rect.height);
    dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    bake = dpr * clamp(2.6 / dpr, 1, 1 + ZOOM);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    g = opts.layout(W, H);
    bakeDisc();
    bakeSheen();
    bakeTint();
    bakeCaliper();
    draw();
  }

  function draw() {
    const { cx, cy, r } = g;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // Scrolling pushes in on the caliper and brings it to the middle of the viewfinder.
    if (progress > 0) {
      const e = smooth(0, 1, progress);
      const z = 1 + ZOOM * e;
      const fx = cx + Math.cos(CAL) * r * 0.8;
      const fy = cy + Math.sin(CAL) * r * 0.8;
      const tx = fx + (W * FOCUS[0] - fx) * e;
      const ty = fy + (H * FOCUS[1] - fy) * e;
      ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (tx - fx * z), dpr * (ty - fy * z));
    }
    const ox = cx;
    const oy = cy + pY;

    // the disc's shadow on the dark behind it
    const sh = ctx.createRadialGradient(ox + r * 0.1, oy + r * 0.16, r * 0.6, ox + r * 0.1, oy + r * 0.16, r * 1.28);
    sh.addColorStop(0, "rgba(0,0,0,0.7)");
    sh.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = sh;
    ctx.fillRect(ox - r * 1.4, oy - r * 1.3, r * 2.9, r * 2.9);

    // the disc, smeared while it spins fast
    const a = angle + pAngle + progress * 2.6;
    const step = omega / 60;
    const n = Math.min(7, 1 + Math.floor(Math.abs(step) / 0.035));
    const S = tex.width / bake;
    for (let k = 0; k < n; k++) {
      ctx.save();
      ctx.globalAlpha = k === 0 ? 1 : 1 / (k + 1);
      ctx.translate(ox, oy);
      ctx.rotate(a - (step * k) / n);
      ctx.drawImage(tex, -S / 2, -S / 2, S, S);
      ctx.restore();
    }

    // light that stays put
    ctx.globalCompositeOperation = "screen";
    ctx.drawImage(sheen, ox - S / 2, oy - S / 2, S, S);

    // temper colours, settling in as it cools
    const tintA = 0.16 + 0.22 * smooth(0.15, 0.75, 1 - heat) - 0.1 * smooth(0.6, 1, 1 - heat);
    ctx.globalCompositeOperation = "color";
    ctx.globalAlpha = Math.max(0, tintA);
    ctx.drawImage(tint, ox - S / 2, oy - S / 2, S, S);
    ctx.globalAlpha = 1;

    // heat: the friction ring darkens to cherry red, then glows orange in the pads' band; a bloom past its edge
    if (heat > 0.01) {
      const ring = () => {
        ctx.beginPath();
        ctx.arc(ox, oy, r * 0.995, 0, TAU);
        ctx.arc(ox, oy, r * 0.585, 0, TAU, true);
      };
      ctx.globalCompositeOperation = "multiply";
      ctx.globalAlpha = Math.min(0.9, heat * 1.05);
      ring();
      ctx.fillStyle = "rgb(255,118,78)";
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "lighter";
      const hot = Math.pow(heat, 1.25);
      const hg = ctx.createRadialGradient(ox, oy, r * 0.585, ox, oy, r);
      hg.addColorStop(0, "rgba(255,70,10,0)");
      hg.addColorStop(0.22, `rgba(255,${Math.round(70 + 60 * hot)},${Math.round(10 + 20 * hot)},${0.5 * hot})`);
      hg.addColorStop(0.62, `rgba(255,${Math.round(90 + 80 * hot)},${Math.round(20 + 40 * hot)},${0.62 * hot})`);
      hg.addColorStop(1, `rgba(255,70,10,${0.28 * hot})`);
      ring();
      ctx.fillStyle = hg;
      ctx.fill();
      const bl = ctx.createRadialGradient(ox, oy, r * 0.99, ox, oy, r * 1.42);
      bl.addColorStop(0, `rgba(255,80,20,${0.34 * hot})`);
      bl.addColorStop(1, "rgba(255,80,20,0)");
      ctx.beginPath();
      ctx.arc(ox, oy, r * 1.42, 0, TAU);
      ctx.arc(ox, oy, r * 0.99, 0, TAU, true);
      ctx.fillStyle = bl;
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";

    // the caliper (it doesn't turn)
    const C = cal.width / bake;
    ctx.drawImage(cal, ox - C / 2, oy - C / 2, C, C);

    // sparks off the trailing edge of the pads
    if (sparks.length) {
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      const buckets: [string, number, Spark[]][] = [
        ["rgba(255,244,214,0.95)", 1.6, []],
        ["rgba(255,170,70,0.8)", 1.3, []],
        ["rgba(255,92,31,0.55)", 1, []],
      ];
      for (const s of sparks) {
        const f = s.age / s.life;
        buckets[f < 0.3 ? 0 : f < 0.65 ? 1 : 2][2].push(s);
      }
      for (const [col, lw, list] of buckets) {
        if (!list.length) continue;
        ctx.beginPath();
        for (const s of list) {
          ctx.moveTo(s.x, s.y + pY);
          ctx.lineTo(s.x - s.vx * 0.022, s.y + pY - s.vy * 0.022);
        }
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.stroke();
      }
      ctx.globalCompositeOperation = "source-over";
    }
    opts.onTick?.(heat, tNow);
  }

  function emit(dt: number) {
    const { cx, cy, r } = g;
    const n = Math.min(40, omega * 9 * dt + rand());
    for (let i = 0; i < Math.floor(n); i++) {
      const a = CAL + SPAN - 0.02 + rand() * 0.05;
      const rr = r * (0.64 + rand() * 0.34);
      const speed = Math.min(1700, omega * rr * (0.28 + rand() * 0.22));
      const spread = (rand() - 0.5) * 0.5;
      const tx = -Math.sin(a + spread);
      const ty = Math.cos(a + spread);
      sparks.push({
        x: cx + Math.cos(a) * rr,
        y: cy + Math.sin(a) * rr,
        vx: tx * speed,
        vy: ty * speed - rand() * 120,
        age: 0,
        life: 0.25 + rand() * 0.5,
      });
    }
  }

  function frame(ts: number) {
    raf = 0;
    if (disposed) return;
    const dt = last ? Math.min(0.05, (ts - last) / 1000) : 1 / 60;
    last = ts;
    let busy = false;

    if (introOn) {
      if (t0 < 0) t0 = ts;
      tNow = (ts - t0) / 1000;
      const u = clamp(tNow / STOP);
      omega = W0 * (1 - u) * (1 - u);
      angle = ((W0 * STOP) / 3) * (1 - Math.pow(1 - u, 3));
      heat = Math.pow(1 - smooth(0.25, 4.6, tNow), 1.4);
      if (omega > 4) emit(dt);
      if (tNow > 4.8) {
        introOn = false;
        omega = 0;
        heat = 0;
        angle = 0;
      } else busy = true;
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.age += dt;
      if (s.age >= s.life) {
        sparks.splice(i, 1);
        continue;
      }
      s.vy += 1900 * dt;
      s.vx *= 1 - 0.6 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
    if (sparks.length) busy = true;

    const k = 1 - Math.pow(0.0015, dt);
    pAngle += (pTarget - pAngle) * k;
    pY += (pYTarget - pY) * k;
    if (Math.abs(pTarget - pAngle) > 0.0005 || Math.abs(pYTarget - pY) > 0.05) busy = true;

    draw();
    if (busy) need();
    else last = 0;
  }

  function need() {
    if (!raf && visible && !disposed && !document.hidden) raf = requestAnimationFrame(frame);
  }
  const onVis = () => {
    if (!document.hidden) {
      last = 0;
      need();
    }
  };
  document.addEventListener("visibilitychange", onVis);

  resize();

  return {
    intro() {
      introOn = true;
      t0 = -1;
      omega = W0;
      heat = 1;
      need();
    },
    rest() {
      introOn = false;
      omega = 0;
      heat = 0;
      angle = 0;
      tNow = 99;
      draw();
    },
    setPointer(x, y) {
      pTarget = x * 0.22;
      pYTarget = y * g.r * 0.02;
      need();
    },
    setProgress(p) {
      progress = p;
      if (!raf) draw();
    },
    setVisible(v) {
      visible = v;
      if (v) {
        last = 0;
        need();
      }
    },
    resize,
    geo: () => g,
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVis);
      canvas.width = canvas.height = 0;
    },
  };
}
