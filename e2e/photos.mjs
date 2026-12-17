/**
 * Real photos of people, for testing face matching and body finding. They are
 * the sample photos from the Human library (MIT), fetched on first use into
 * e2e/.photos and never committed. Set ZQ_PHOTOS to use a copy you already have.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./boot.mjs";

const DIR = join(ROOT, "e2e/.photos");

export function photo(name) {
  const dir = process.env.ZQ_PHOTOS ?? join(DIR, "samples/in");
  if (!existsSync(join(dir, name))) {
    if (process.env.ZQ_PHOTOS) throw new Error(`${name} is not in ${dir}`);
    execFileSync("git", ["clone", "--depth", "1", "--filter=blob:none", "--sparse", "https://github.com/vladmandic/human", DIR], { stdio: "inherit" });
    execFileSync("git", ["-C", DIR, "sparse-checkout", "set", "samples/in"], { stdio: "inherit" });
  }
  return join(dir, name);
}

/** Three photos of one man on his own, and one of him between two other people. */
export const SOLO = ["person-vlado1.jpg", "person-vlado5.jpg", "person-vlado.jpg"];
export const GROUP = "group-2.jpg";
