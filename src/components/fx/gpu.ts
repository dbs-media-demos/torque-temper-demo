import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/** No scene renders above this: past it a weak laptop pays for pixels nobody sees. */
export const MAX_DPR = 1.5;
export const dpr = () => Math.min(window.devicePixelRatio || 1, MAX_DPR);

const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;

/**
 * The renderer every scene uses. `strict` (everyone but the stills script, which renders on
 * SwiftShader) asks for a real GPU and throws without one, so the caller keeps its still.
 */
export function makeRenderer(canvas: HTMLCanvasElement, strict: boolean) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
    failIfMajorPerformanceCaveat: strict,
    preserveDrawingBuffer: false,
  });
  if (strict) {
    const gl = renderer.getContext();
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    if (SOFTWARE.test(name)) {
      renderer.dispose();
      renderer.forceContextLoss();
      throw new Error(`software renderer: ${name}`);
    }
  }
  renderer.debug.checkShaderErrors = false;
  return renderer;
}

/**
 * Building a scene is split at these points, so no single step blocks the page (or a scene
 * already running) for long: each resumes in the next idle moment between frames.
 */
export const breathe = () =>
  new Promise<void>((r) => (typeof requestIdleCallback === "function" ? requestIdleCallback(() => r(), { timeout: 100 }) : setTimeout(r, 0)));

/** Resolves once every material's program has linked (without blocking on the link). */
async function linked(renderer: THREE.WebGLRenderer, materials: Iterable<THREE.Material>) {
  const left = new Set(materials);
  while (left.size) {
    for (const m of left) {
      const program = (renderer.properties.get(m) as { currentProgram?: { isReady: () => boolean } }).currentProgram;
      if (!program || program.isReady()) left.delete(m);
    }
    if (left.size) await new Promise((r) => setTimeout(r, 10));
  }
}

/**
 * The studio reflections both scenes use, prefiltered. PMREM links its filter shaders the first
 * time it draws, which blocks the page for a quarter of a second, so it runs twice: a dry run in
 * which every draw only starts compiling (the programs then link in the background, with the exact
 * render state the real draws use), and the real run once they're all ready.
 */
export async function roomEnvironment(renderer: THREE.WebGLRenderer, sigma: number) {
  const room = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const pending = new Set<THREE.Material>();
  const render = renderer.render;
  renderer.render = (scene, camera) => renderer.compile(scene, camera).forEach((m) => pending.add(m));
  try {
    pmrem.fromScene(room, sigma).dispose();
  } finally {
    renderer.render = render;
  }
  await linked(renderer, pending);
  await breathe();
  const env = pmrem.fromScene(room, sigma).texture;
  pmrem.dispose();
  room.dispose();
  return env;
}

/**
 * Gets a scene ready to show without a hitch: uploads its textures and starts compiling its shaders
 * a few at a time between frames, waits for them to link in the background (the `compileAsync`
 * idea, in idle-sized steps), then draws one frame while the canvas is still invisible (shadow
 * maps and anything compile skips happen now, never mid-scroll) and waits for the GPU to finish it.
 */
export async function warmUp(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, gone: () => boolean) {
  scene.updateMatrixWorld();
  const textures = new Set<THREE.Texture>();
  const meshes: THREE.Object3D[] = [];
  scene.traverseVisible((o) => {
    const mat = (o as THREE.Mesh).material;
    if (!mat) return;
    meshes.push(o);
    for (const m of Array.isArray(mat) ? mat : [mat]) for (const v of Object.values(m)) if ((v as THREE.Texture)?.isTexture) textures.add(v as THREE.Texture);
  });
  let t0 = performance.now();
  const pace = async () => {
    if (performance.now() - t0 < 12) return;
    await breathe();
    t0 = performance.now();
  };
  for (const t of textures) {
    if (gone()) return;
    renderer.initTexture(t);
    await pace();
  }
  const materials = new Set<THREE.Material>();
  for (const o of meshes) {
    if (gone()) return;
    renderer.compile(o, camera, scene).forEach((m) => materials.add(m));
    await pace();
  }
  await linked(renderer, materials);
  if (gone()) return;
  await breathe();
  renderer.render(scene, camera);
  await gpuDone(renderer);
  await new Promise((r) => requestAnimationFrame(r));
}

/**
 * Resolves when the GPU has really drawn everything sent so far. The first draw of each shader
 * does more work on the GPU side than in script, so the canvas waits for it before it shows.
 */
function gpuDone(renderer: THREE.WebGLRenderer) {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!sync) return Promise.resolve();
  gl.flush();
  const t0 = performance.now();
  return new Promise<void>((resolve) => {
    const poll = () => {
      const s = gl.clientWaitSync(sync, 0, 0);
      if (s === gl.TIMEOUT_EXPIRED && performance.now() - t0 < 3000) return void setTimeout(poll, 8);
      gl.deleteSync(sync);
      resolve();
    };
    poll();
  });
}
