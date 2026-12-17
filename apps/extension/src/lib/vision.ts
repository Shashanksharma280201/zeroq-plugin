import { clearFaces, type Box, type Face, type Person, type Pose } from "@zq/core";
import type { VisionReply, VisionRequest } from "../vision-worker.ts";

/**
 * The page's side of the vision engine (vision-worker.ts): what is in a photo
 * of you, worked out on this device in a worker so the page stays smooth.
 *
 * Nothing about a face is saved: the readings live in memory while photos are
 * being added, and are gone when the page closes.
 */
export interface PhotoRead {
  /** clear faces, largest first */
  faces: Face[];
  /** every whole person the photo shows */
  people: Person[];
  w: number;
  h: number;
}

const TIMEOUT = 120_000;
let worker: Worker | null = null;
let broken = false;
let seq = 0;
const waiting = new Map<number, (r: VisionReply | null) => void>();

function give(id: number, r: VisionReply | null) {
  waiting.get(id)?.(r);
  waiting.delete(id);
}

function ask(msg: VisionRequest extends infer T ? (T extends any ? Omit<T, "id"> : never) : never): Promise<VisionReply | null> {
  if (broken) return Promise.resolve(null);
  try {
    if (!worker) {
      worker = new Worker("vision.js");
      worker.onmessage = (e: MessageEvent<VisionReply>) => give(e.data.id, e.data);
      worker.onerror = () => {
        broken = true;
        for (const id of [...waiting.keys()]) give(id, null);
      };
    }
    const id = ++seq;
    return new Promise((resolve) => {
      waiting.set(id, resolve);
      setTimeout(() => give(id, null), TIMEOUT);
      worker!.postMessage({ ...msg, id });
    });
  } catch {
    broken = true;
    return Promise.resolve(null);
  }
}

/** Loads the models ahead of the first photo. Resolves false when photos cannot be read in this browser. */
export async function warmVision(): Promise<boolean> {
  const r = await ask({ warm: true });
  if (!r?.ok) broken = true;
  return !!r?.ok;
}

/** The faces and people in a photo, or null when the photo (or this browser) cannot be read. */
export async function readPhoto(blob: Blob): Promise<PhotoRead | null> {
  const r = await ask({ blob });
  if (!r?.ok || !("faces" in r)) return null;
  return { faces: clearFaces(r.faces), people: r.people, w: r.w, h: r.h };
}

/** Where one person's shoulders, hips, knees and ankles are, or null when they cannot be found. */
export async function readPose(blob: Blob, person: Box): Promise<Pose | null> {
  const r = await ask({ blob, pose: person });
  if (!r?.ok || !("points" in r)) return null;
  return r.points;
}

/** Lets go of the models and their memory once photos are done with. */
export function stopVision() {
  worker?.terminate();
  worker = null;
  for (const id of [...waiting.keys()]) give(id, null);
}
