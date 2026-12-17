import { bodyBox, type Box, type Face } from "./faces.ts";
import type { Category } from "./types.ts";

/**
 * The body engine's reasoning: which whole person a face belongs to, and which
 * part of a photo shows each garment.
 *
 * The vision engine (in the extension) finds every person in a photo and, for
 * one person, their shoulders, hips, knees and ankles. This file turns that
 * into the two things Zero Q needs: the box around the whole of you, so a group
 * photo can be cut down to you and you can see it was done right; and the box
 * around your top, your bottom and your shoes, so each piece you wear can sit
 * in your wardrobe as its own picture.
 *
 * Pure functions, no browser needed.
 */

export interface Person {
  /** the whole person as the photo shows them: left, top, right, bottom as fractions of the photo */
  box: Box;
  /** how sure the detector is that this is a person, 0..1 */
  score: number;
}

/** Seventeen body points, each [x, y, confidence] with x and y as fractions of the photo. */
export type Pose = Array<[number, number, number]>;
export const POINT = { nose: 0, leftShoulder: 5, rightShoulder: 6, leftHip: 11, rightHip: 12, leftKnee: 13, rightKnee: 14, leftAnkle: 15, rightAnkle: 16 } as const;
const SEEN = 0.3;

/**
 * The person a face belongs to: their box holds the face, near the top and
 * roughly in the middle. Returns null when no detected person fits, for
 * example when the detector missed them.
 */
export function personFor(face: Face, people: Person[]): Person | null {
  const fx = (face.box[0] + face.box[2]) / 2, fy = (face.box[1] + face.box[3]) / 2;
  const fw = face.box[2] - face.box[0], fh = face.box[3] - face.box[1];
  let best: Person | null = null, bestCost = Infinity;
  for (const p of people) {
    const [l, t, r, b] = p.box;
    const w = r - l, h = b - t;
    if (fx < l - fw * 0.2 || fx > r + fw * 0.2 || fy < t - fh * 0.6 || fy > b) continue;
    if (w < fw * 0.9 || h < fh * 1.5) continue; // a box smaller than the head is not their body
    const down = (fy - t) / h; // a head sits in the top part of its body
    if (down > 0.5) continue;
    const cost = Math.abs((fx - (l + r) / 2) / w) + down * 0.6 - p.score * 0.2;
    if (cost < bestCost) { best = p; bestCost = cost; }
  }
  return best;
}

export interface WholeBody {
  box: Box;
  /** true when the box is the person as detected; false when it is worked out from the face alone */
  seen: boolean;
}

/**
 * The whole of you in a photo. When the detector found your body, that is the
 * box, stretched up to take in your hair. Otherwise it is estimated from your
 * face. `aspect` is the photo's width divided by its height.
 */
export function wholeBody(face: Face, faces: Face[], people: Person[], aspect: number): WholeBody {
  const p = personFor(face, people);
  if (!p) return { box: bodyBox(face, faces, aspect), seen: false };
  const fh = face.box[3] - face.box[1];
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  const padX = (p.box[2] - p.box[0]) * 0.04;
  return { box: [clamp(p.box[0] - padX), clamp(Math.min(p.box[1], face.box[1] - fh * 0.55)), clamp(p.box[2] + padX), clamp(p.box[3] + 0.01)], seen: true };
}

const mid = (a?: [number, number, number], b?: [number, number, number]): number | null => {
  const ok = [a, b].filter((p): p is [number, number, number] => !!p && p[2] >= SEEN);
  return ok.length ? ok.reduce((s, p) => s + p[1], 0) / ok.length : null;
};

/**
 * The part of the photo that shows one kind of garment on you, inside your
 * body box. With body points it follows your shoulders, hips and ankles; with
 * none it falls back to usual proportions. Returns null when that part of you
 * is not in the photo (shoes in a waist-up shot).
 */
export function garmentBox(category: Category, body: Box, pose: Pose | null): Box | null {
  const [l, t, r, b] = body;
  const h = b - t;
  const shoulders = pose ? mid(pose[POINT.leftShoulder], pose[POINT.rightShoulder]) : null;
  const hips = pose ? mid(pose[POINT.leftHip], pose[POINT.rightHip]) : null;
  const knees = pose ? mid(pose[POINT.leftKnee], pose[POINT.rightKnee]) : null;
  const ankles = pose ? mid(pose[POINT.leftAnkle], pose[POINT.rightAnkle]) : null;
  const clampY = (y: number) => Math.min(b, Math.max(t, y));
  // usual proportions of a standing figure, used for whatever the body points did not show
  const sh = shoulders ?? t + h * 0.17;
  const hp = hips ?? (shoulders != null ? Math.min(b, shoulders + h * 0.33) : t + h * 0.5);
  const fullLength = ankles != null ? ankles < b + 0.02 : pose ? knees != null && hp < t + h * 0.62 : h / Math.max(0.01, r - l) > 0.9 && hp < t + h * 0.6;
  const torso = Math.max(0.02, hp - sh);
  const feet = ankles ?? (fullLength ? b - h * 0.07 : null);
  switch (category) {
    case "top":
    case "outerwear":
      return [l, clampY(sh - torso * 0.28), r, clampY(hp + torso * 0.22)];
    case "bottom": {
      if (hp > b - h * 0.12) return null; // cut off at the waist
      return [l, clampY(hp - torso * 0.18), r, clampY(feet != null ? feet + h * 0.015 : b)];
    }
    case "one-piece":
      return [l, clampY(sh - torso * 0.28), r, clampY(feet != null ? feet : b)];
    case "footwear":
      return feet != null && fullLength ? [l, clampY(feet - h * 0.07), r, b] : null;
    default:
      return null;
  }
}
