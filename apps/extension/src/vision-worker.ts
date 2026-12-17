/**
 * The vision engine: everything Zero Q sees in a photo of you, worked out on
 * this device.
 *
 *   faces   where each face is, and 128 numbers per face that say how alike two
 *           faces are (used to tell which person is you)
 *   people  the box around each whole person, as far as the photo shows them
 *   pose    for one person: shoulders, hips, knees and ankles, so the photo can
 *           be cut into top, bottom and shoes
 *
 * Runs in a worker so the page stays smooth. Nothing here touches the network:
 * the models ship inside the extension and photos never leave the browser for
 * this step. Face measurements stay in memory and are never saved.
 */
import * as faceapi from "@vladmandic/face-api";

type Box = [number, number, number, number];
export interface WorkerFace {
  /** face box as fractions of the photo: left, top, right, bottom */
  box: Box;
  score: number;
  d: Float32Array;
}
export interface WorkerPerson {
  /** the whole person as the photo shows them, as fractions of the photo */
  box: Box;
  score: number;
}
/** One body point: x and y as fractions of the photo, and how sure the model is (0 to 1). */
export type WorkerPoint = [number, number, number];
export type VisionRequest = { id: number; blob: Blob } | { id: number; warm: true } | { id: number; blob: Blob; pose: Box };
export type VisionReply =
  | { id: number; ok: true; faces: WorkerFace[]; people: WorkerPerson[]; w: number; h: number; ms: number; backend: string; tried?: string[] }
  | { id: number; ok: true; points: WorkerPoint[]; ms: number }
  | { id: number; ok: false; error: string };

const MAX_SIDE = 1600;
/** Photos wider than this get a second, closer look in tiles, so small faces at the back of a group are found. */
const TILE_FROM = 900;
const MIN_SCORE = 0.35;

const PERSON_SIDE = 512;
const POSE_SIDE = 192;
const MIN_PERSON = 0.3;

const tf = faceapi.tf as any;
let ready: Promise<string> | null = null;
let personModel: any = null;
let poseModel: Promise<any> | null = null;
const modelUrl = (name: string) => new URL(`/models/${name}.json`, self.location.href).href;

/** A real graphics chip is fastest. Without one, WebAssembly is far quicker than drawing in software. */
function hasGraphicsChip(): boolean {
  try {
    const gl = new OffscreenCanvas(1, 1).getContext("webgl2") ?? new OffscreenCanvas(1, 1).getContext("webgl");
    if (!gl) return false;
    const info = (gl as any).getExtension("WEBGL_debug_renderer_info");
    const name = String(info ? (gl as any).getParameter(info.UNMASKED_RENDERER_WEBGL) : "");
    return !/swiftshader|llvmpipe|software|basic render/i.test(name);
  } catch {
    return false;
  }
}

/** Why a faster way to run the models was passed over. Shown only when someone asks for help. */
const tried: string[] = [];

async function pickBackend(): Promise<string> {
  tf.setWasmPaths("/wasm/");
  // One thread: the threaded build starts helper workers from blob addresses, which extension pages do not allow.
  tf.env().set("WASM_HAS_MULTITHREAD_SUPPORT", false);
  for (const name of hasGraphicsChip() ? ["webgl", "wasm", "cpu"] : ["wasm", "webgl", "cpu"]) {
    try {
      if (await tf.setBackend(name)) {
        await tf.ready();
        return name;
      }
      tried.push(`${name}: not available`);
    } catch (e: any) {
      tried.push(`${name}: ${e?.message ?? e}`);
    }
  }
  throw new Error("No way to run the face models in this browser");
}

function start(): Promise<string> {
  ready ??= (async () => {
    const no = () => { throw new Error("not available in a worker"); };
    // The library expects a page. Give it the worker's own canvas and fetch.
    faceapi.env.setEnv({
      Canvas: OffscreenCanvas as any,
      CanvasRenderingContext2D: OffscreenCanvasRenderingContext2D as any,
      Image: class {} as any,
      ImageData: ImageData as any,
      Video: class {} as any,
      createCanvasElement: () => new OffscreenCanvas(1, 1) as any,
      createImageElement: no,
      createVideoElement: no,
      fetch: (url: any, init?: any) => fetch(url, init),
      readFile: no,
    } as any);
    const backend = await pickBackend();
    // A path from the extension's root. (The library mangles full chrome-extension:// addresses.)
    const base = "/models";
    await Promise.all([
      faceapi.nets.ssdMobilenetv1.loadFromUri(base),
      faceapi.nets.faceLandmark68Net.loadFromUri(base),
      faceapi.nets.faceRecognitionNet.loadFromUri(base),
      tf.loadGraphModel(modelUrl("centernet")).then((m: any) => { personModel = m; }),
    ]);
    return backend;
  })();
  return ready;
}

interface Found { x: number; y: number; w: number; h: number; score: number; d: Float32Array }

async function detect(canvas: OffscreenCanvas, sx: number, sy: number, sw: number, sh: number): Promise<Found[]> {
  const ctx = canvas.getContext("2d", { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D;
  const input = tf.browser.fromPixels(ctx.getImageData(sx, sy, sw, sh));
  try {
    const res = await faceapi
      .detectAllFaces(input, new faceapi.SsdMobilenetv1Options({ minConfidence: MIN_SCORE, maxResults: 30 }))
      .withFaceLandmarks()
      .withFaceDescriptors();
    return res.map((r) => {
      const b = r.detection.box;
      return { x: sx + b.x, y: sy + b.y, w: b.width, h: b.height, score: r.detection.score, d: r.descriptor };
    });
  } finally {
    input.dispose();
  }
}

function overlap(a: Found, b: Found): number {
  const x0 = Math.max(a.x, b.x), y0 = Math.max(a.y, b.y);
  const x1 = Math.min(a.x + a.w, b.x + b.w), y1 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
  return inter / Math.min(a.w * a.h, b.w * b.h);
}

/** Draws the photo once, at a size the models can work with. */
async function draw(blob: Blob) {
  const bmp = await createImageBitmap(blob);
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const full = { w: bmp.width, h: bmp.height };
  const w = Math.max(1, Math.round(bmp.width * scale)), h = Math.max(1, Math.round(bmp.height * scale));
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext("2d", { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return { canvas, ctx, w, h, full };
}

const unit = (n: number) => Math.min(1, Math.max(0, n));
const iou = (a: Box, b: Box) => {
  const inter = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  return inter / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter || 1);
};

/** Every whole person in the photo. The detector sees the photo squeezed to a square, so its boxes are already fractions. */
async function findPeople(ctx: OffscreenCanvasRenderingContext2D, w: number, h: number): Promise<WorkerPerson[]> {
  if (!personModel) return [];
  const out = tf.tidy(() => {
    const img = tf.browser.fromPixels(ctx.getImageData(0, 0, w, h));
    const sq = tf.expandDims(tf.image.resizeBilinear(img, [PERSON_SIDE, PERSON_SIDE]), 0);
    return personModel.execute(sq, ["tower_0/detections"]);
  });
  const rows: number[][] = (await out.array())[0];
  out.dispose();
  const found = rows
    .filter((r) => Math.round(r[5]) === 0 && r[4] >= MIN_PERSON) // class 0 is "person"
    .map((r) => ({ box: [unit(r[0] / PERSON_SIDE), unit(r[1] / PERSON_SIDE), unit(r[2] / PERSON_SIDE), unit(r[3] / PERSON_SIDE)] as Box, score: r[4] }))
    .filter((p) => p.box[2] - p.box[0] > 0.02 && p.box[3] - p.box[1] > 0.05)
    .sort((a, b) => b.score - a.score);
  const kept: WorkerPerson[] = [];
  for (const p of found) if (!kept.some((k) => iou(k.box, p.box) > 0.6)) kept.push(p);
  return kept.slice(0, 30);
}

/**
 * Seventeen body points for the one person inside `box`. The person is cut out
 * with a little room around them and set on a square, which is what the pose
 * model expects.
 */
async function findPose(blob: Blob, box: Box): Promise<WorkerPoint[]> {
  poseModel ??= tf.loadGraphModel(modelUrl("movenet-lightning"));
  const model = await poseModel;
  const { canvas, w, h } = await draw(blob);
  const padX = (box[2] - box[0]) * 0.08, padY = (box[3] - box[1]) * 0.04;
  const x0 = unit(box[0] - padX) * w, y0 = unit(box[1] - padY) * h, x1 = unit(box[2] + padX) * w, y1 = unit(box[3] + padY) * h;
  const side = Math.max(x1 - x0, y1 - y0);
  const ox = (side - (x1 - x0)) / 2, oy = (side - (y1 - y0)) / 2;
  const sq = new OffscreenCanvas(POSE_SIDE, POSE_SIDE);
  const sctx = sq.getContext("2d", { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D;
  sctx.fillStyle = "#808080";
  sctx.fillRect(0, 0, POSE_SIDE, POSE_SIDE);
  const k = POSE_SIDE / side;
  sctx.drawImage(canvas, x0, y0, x1 - x0, y1 - y0, ox * k, oy * k, (x1 - x0) * k, (y1 - y0) * k);
  const out = tf.tidy(() => model.execute(tf.expandDims(tf.cast(tf.browser.fromPixels(sctx.getImageData(0, 0, POSE_SIDE, POSE_SIDE)), "int32"), 0)));
  const pts: number[][] = (await out.array())[0][0];
  out.dispose();
  // the model answers in (y, x) of the square: put the points back on the photo
  return pts.map(([y, x, s]) => [unit((x0 - ox + x * side) / w), unit((y0 - oy + y * side) / h), s] as WorkerPoint);
}

async function read(blob: Blob): Promise<{ faces: WorkerFace[]; people: WorkerPerson[]; w: number; h: number }> {
  const { canvas, ctx, w, h, full } = await draw(blob);
  const people = await findPeople(ctx, w, h);

  let found = await detect(canvas, 0, 0, w, h);
  // The first pass sees the photo shrunk to about 512 pixels. When the biggest face is small in it
  // (a full-length group shot), the people beside or behind may be too small to see: look closer.
  const seen = 512 / Math.max(w, h);
  const biggest = Math.max(0, ...found.map((f) => f.h)) * seen;
  if (Math.max(w, h) > TILE_FROM && biggest < 60) {
    // Four overlapping quarters. A face cut by a tile edge is found whole in the neighbour or in the full pass.
    const tw = Math.round(w * 0.6), th = Math.round(h * 0.6);
    for (const [tx, ty] of [[0, 0], [w - tw, 0], [0, h - th], [w - tw, h - th]]) {
      const edge = 3;
      const more = (await detect(canvas, tx, ty, tw, th)).filter((f) => {
        // drop faces touching an inner tile edge: they may be half a face
        const cutL = tx > 0 && f.x - tx < edge, cutT = ty > 0 && f.y - ty < edge;
        const cutR = tx + tw < w && tx + tw - (f.x + f.w) < edge, cutB = ty + th < h && ty + th - (f.y + f.h) < edge;
        return !(cutL || cutT || cutR || cutB);
      });
      found.push(...more);
    }
  }
  // The same face can turn up in several passes: keep the most certain copy.
  const kept: Found[] = [];
  for (const f of found.sort((a, b) => b.score - a.score)) if (!kept.some((k) => overlap(k, f) > 0.45)) kept.push(f);
  kept.sort((a, b) => b.w * b.h - a.w * a.h);
  return {
    w: full.w, h: full.h, people,
    faces: kept.slice(0, 30).map((f) => ({ box: [unit(f.x / w), unit(f.y / h), unit((f.x + f.w) / w), unit((f.y + f.h) / h)], score: f.score, d: f.d })),
  };
}

let chain: Promise<unknown> = Promise.resolve();
const post = (r: VisionReply) => (self as any).postMessage(r);
self.onmessage = (e: MessageEvent<VisionRequest>) => {
  const msg = e.data;
  chain = chain.then(async () => {
    const t0 = performance.now();
    try {
      const backend = await start();
      if ("warm" in msg) return post({ id: msg.id, ok: true, faces: [], people: [], w: 0, h: 0, ms: performance.now() - t0, backend, tried });
      if ("pose" in msg) return post({ id: msg.id, ok: true, points: await findPose(msg.blob, msg.pose), ms: performance.now() - t0 });
      post({ id: msg.id, ok: true, ...(await read(msg.blob)), ms: performance.now() - t0, backend });
    } catch (err: any) {
      post({ id: msg.id, ok: false, error: err?.message ?? String(err) });
    }
  });
};
