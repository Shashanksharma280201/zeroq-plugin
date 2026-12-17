import { describe, expect, it } from "vitest";
import { garmentBox, personFor, wholeBody, type Person, type Pose } from "../src/body.ts";
import type { Box, Face } from "../src/faces.ts";

const face = (box: Box): Face => ({ box, score: 0.99, d: [] });
const person = (box: Box, score = 0.8): Person => ({ box, score });
/** a standing figure inside `box`: shoulders, hips, knees and ankles where they usually are */
function standing(box: Box, upTo: "ankles" | "hips" = "ankles"): Pose {
  const [l, t, r, b] = box, w = r - l, h = b - t;
  const at = (fx: number, fy: number, s = 0.8): [number, number, number] => [l + w * fx, t + h * fy, s];
  const pts: Pose = Array.from({ length: 17 }, () => [0, 0, 0] as [number, number, number]);
  pts[0] = at(0.5, 0.07);
  pts[5] = at(0.3, 0.18); pts[6] = at(0.7, 0.18);
  pts[11] = at(0.38, 0.52); pts[12] = at(0.62, 0.52);
  if (upTo === "ankles") { pts[13] = at(0.38, 0.74); pts[14] = at(0.62, 0.74); pts[15] = at(0.4, 0.94); pts[16] = at(0.6, 0.94); }
  return pts;
}

describe("whose body is whose", () => {
  const me = face([0.46, 0.12, 0.54, 0.22]);
  const mine = person([0.38, 0.08, 0.62, 0.98]);
  const left = person([0.1, 0.1, 0.36, 0.97], 0.9);
  const row = person([0.4, 0.02, 0.6, 0.5], 0.7); // someone in the row behind, their box ends at the waist

  it("matches a face to the body that holds it near the top", () => {
    expect(personFor(me, [left, mine])).toBe(mine);
    expect(personFor(face([0.2, 0.13, 0.27, 0.22]), [left, mine])).toBe(left);
  });

  it("does not take a body whose middle the face sits in", () => {
    // a child's face at the waist height of an adult standing behind
    const child = face([0.47, 0.55, 0.53, 0.63]);
    expect(personFor(child, [mine])).toBeNull();
  });

  it("prefers the body the face is centred on when two overlap", () => {
    const beside = person([0.48, 0.09, 0.8, 0.98], 0.85);
    expect(personFor(me, [beside, mine])).toBe(mine);
    expect(personFor(me, [row, mine])).toBe(mine);
  });

  it("gives the detected body, stretched to take in the hair", () => {
    const w = wholeBody(me, [me], [left, mine], 1.5);
    expect(w.seen).toBe(true);
    expect(w.box[1]).toBeLessThan(0.08);
    expect(w.box[3]).toBeCloseTo(0.99);
    expect(w.box[0]).toBeLessThan(0.38);
    expect(w.box[2]).toBeGreaterThan(0.62);
  });

  it("falls back to an estimate from the face when no body was detected", () => {
    const w = wholeBody(me, [me], [], 1.5);
    expect(w.seen).toBe(false);
    expect(w.box[1]).toBeLessThan(0.12);
    expect(w.box[3]).toBeGreaterThan(0.9);
  });
});

describe("where each garment is", () => {
  const body: Box = [0.3, 0.05, 0.7, 0.95];
  const pose = standing(body);

  it("cuts a top from shoulders to hips and a bottom from hips to ankles", () => {
    const top = garmentBox("top", body, pose)!, bottom = garmentBox("bottom", body, pose)!;
    expect(top[1]).toBeLessThan(0.212); // above the shoulders
    expect(top[3]).toBeGreaterThan(0.518); // below the hips
    expect(top[3]).toBeLessThan(0.66);
    expect(bottom[1]).toBeLessThan(0.518);
    expect(bottom[1]).toBeGreaterThan(0.42);
    expect(bottom[3]).toBeGreaterThan(0.896); // down to the ankles
    expect(garmentBox("outerwear", body, pose)).toEqual(top);
  });

  it("finds the shoes below the ankles", () => {
    const shoes = garmentBox("footwear", body, pose)!;
    expect(shoes[1]).toBeGreaterThan(0.8);
    expect(shoes[3]).toBe(0.95);
  });

  it("covers shoulders to ankles for a dress or a set", () => {
    const one = garmentBox("one-piece", body, pose)!;
    expect(one[1]).toBeLessThan(0.212);
    expect(one[3]).toBeGreaterThan(0.85);
  });

  it("knows when a photo stops at the waist: no bottom, no shoes", () => {
    const half: Box = [0.2, 0.05, 0.8, 1];
    const pts = standing([0.2, 0.05, 0.8, 1.75], "hips"); // hips land at about 0.93 of the photo
    expect(garmentBox("top", half, pts)).not.toBeNull();
    expect(garmentBox("bottom", half, pts)).toBeNull();
    expect(garmentBox("footwear", half, pts)).toBeNull();
  });

  it("uses usual proportions when the body points are missing", () => {
    const top = garmentBox("top", body, null)!, bottom = garmentBox("bottom", body, null)!;
    expect(top[1]).toBeLessThan(0.25);
    expect(top[3]).toBeGreaterThan(0.45);
    expect(bottom[1]).toBeLessThan(0.55);
    expect(bottom[3]).toBeGreaterThan(0.85);
    expect(garmentBox("accessory", body, pose)).toBeNull();
  });

  it("stays inside the body box", () => {
    for (const c of ["top", "bottom", "footwear", "one-piece"] as const) {
      const g = garmentBox(c, body, pose)!;
      expect(g[0]).toBe(0.3); expect(g[2]).toBe(0.7);
      expect(g[1]).toBeGreaterThanOrEqual(0.05); expect(g[3]).toBeLessThanOrEqual(0.95);
    }
  });
});
