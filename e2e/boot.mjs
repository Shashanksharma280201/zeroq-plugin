/**
 * Starts Chromium with the built extension loaded, for the browser tests.
 * Run `npm run build` first. Uses a throwaway profile every time.
 */
import { chromium } from "playwright";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const DIST = join(ROOT, "apps/extension/dist");

export async function boot({ scheme = "light", viewport = { width: 1280, height: 860 } } = {}) {
  const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "zq-")), {
    headless: true,
    channel: "chromium",
    viewport,
    colorScheme: scheme,
    args: [`--disable-extensions-except=${DIST}`, `--load-extension=${DIST}`],
  });
  const worker = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent("serviceworker"));
  const id = new URL(worker.url()).host;
  const url = (path = "app.html") => `chrome-extension://${id}/${path}`;
  return { ctx, worker, id, url };
}

/** Waits until nothing on the page is still moving (endless spinners aside), so checks and screenshots see the settled screen. */
export const quiet = (page) => page.waitForFunction(() => !document.documentElement.matches(":active-view-transition") && document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getComputedTiming().iterations === Infinity), null, { timeout: 30_000 });

/** Collects pass and fail lines, prints them, and sets the exit code. */
export function checks(name) {
  let failed = 0, passed = 0;
  return {
    ok(label, cond, detail = "") {
      if (cond) passed++; else failed++;
      console.log(`${cond ? "  pass" : "  FAIL"}  ${label}${!cond && detail ? `  (${detail})` : ""}`);
    },
    done() {
      console.log(`${name}: ${passed} passed, ${failed} failed`);
      if (failed) process.exitCode = 1;
    },
  };
}
