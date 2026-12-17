import { garmentBox, wholeBody, type Box, type WardrobeItem } from "@zq/core";
import { addItem, deleteItem, getMeta, listItems, setMeta } from "./db.ts";
import { cropTo } from "./images.ts";
import type { SeenPiece } from "./profile.ts";
import { readPhoto, readPose } from "./vision.ts";

/**
 * Turns the photos of you into wardrobe.
 *
 * The style engine lists the pieces it can see you wearing. For each one, the
 * body engine finds where it sits on you (shoulders to hips for a top, hips to
 * ankles for a bottom) and cuts that part out as the piece's picture. The
 * pieces then live in your wardrobe like anything else you own, so every later
 * "Should I buy this?" can be matched against them.
 */

/** What is known about each saved photo of you, in order. */
export interface Look {
  /** true when the photo shows you from head to below the hips */
  full: boolean;
}
const LOOKS_KEY = "looks";
export const getLooks = async (): Promise<Look[]> => (await getMeta<Look[]>(LOOKS_KEY)) ?? [];

/** Forgets everything taken from your photos: the pieces cut from them and what was noted about each photo. */
export async function clearLooks(): Promise<void> {
  for (const old of (await listItems()).filter((i) => i.source === "photo")) await deleteItem(old.id);
  await setMeta(LOOKS_KEY, []);
}

const WHOLE: Box = [0, 0, 1, 1];

/**
 * Saves the pieces seen in your photos as wardrobe items, replacing the ones
 * found by an earlier reading. Returns the saved pieces.
 */
export async function savePhotoPieces(photos: Blob[], pieces: SeenPiece[]): Promise<WardrobeItem[]> {
  await clearLooks();

  const looks: Look[] = [];
  const saved: WardrobeItem[] = [];
  for (const [n, photo] of photos.entries()) {
    // Each saved photo is already cut down to you, so you are its largest face.
    const read = await readPhoto(photo);
    const me = read?.faces[0];
    const body = read && me ? wholeBody(me, read.faces, read.people, read.w / read.h).box : read?.people[0]?.box ?? WHOLE;
    const pose = read ? await readPose(photo, body) : null;
    looks.push({ full: garmentBox("bottom", body, pose) != null });

    for (const piece of pieces.filter((p) => p.photo === n)) {
      const box = garmentBox(piece.category, body, pose);
      if (!box) continue; // listed, but that part of you is not in the photo
      const cut = await cropTo(photo, box, 0.02).catch(() => null);
      if (!cut) continue;
      const url = URL.createObjectURL(cut);
      try {
        saved.push(await addItem({ name: piece.name, category: piece.category, kind: piece.kind, colors: piece.colors, pattern: piece.pattern, formality: piece.formality, imageSrc: url, source: "photo", look: n }));
      } finally {
        URL.revokeObjectURL(url);
      }
    }
  }
  await setMeta(LOOKS_KEY, looks);
  return saved;
}
