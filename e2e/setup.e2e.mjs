/**
 * Setup, start to finish, in a real browser with the built extension:
 * key, photos (three solo, one group), budget, and what Zero Q understood.
 * Checks the whole-body highlight, the crop, the pieces cut into the wardrobe,
 * and the photos shown in Wardrobe.
 *
 *   npm run build && node e2e/setup.e2e.mjs [light|dark]
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { ROOT, boot, checks, quiet } from "./boot.mjs";
import { mockAI } from "./mock-ai.mjs";
import { GROUP, SOLO, photo } from "./photos.mjs";

const scheme = process.argv[2] === "dark" ? "dark" : "light";
const OUT = join(ROOT, "e2e/out");
mkdirSync(OUT, { recursive: true });
const t = checks(`setup (${scheme})`);
const { ctx, url } = await boot({ scheme });
const calls = await mockAI(ctx);
const page = await ctx.newPage();
const shot = async (name, opts = {}) => { await quiet(page); await page.screenshot({ path: join(OUT, `${name}-${scheme}.png`), ...opts }); };
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));

await page.goto(url("app.html"));
await page.getByRole("button", { name: "Set up Zero Q" }).waitFor();
t.ok("welcome shows the question and one way forward", (await page.locator(".su-hero").innerText()) === "Should I buy this?" && (await page.locator(".su-actions .btn").count()) === 1);
await shot("1-welcome");

// ---- key: a made-up value, in this throwaway browser only ----
await page.getByRole("button", { name: "Set up Zero Q" }).click();
await page.getByLabel("Gemini API key").fill("AIza-test-only");
await page.getByRole("button", { name: "Continue" }).click();

// ---- photos ----
await page.locator(".dropzone").waitFor();
await shot("2-photos-empty");
await page.locator('input[type="file"]').setInputFiles([...SOLO, GROUP].map(photo));
await page.locator(".shot.reading").first().waitFor({ timeout: 20_000 }).catch(() => {});
await page.waitForFunction(() => document.querySelectorAll(".shot.ok").length === 4 && document.querySelector(".shot img.cut") && !document.querySelector(".shot.found"), null, { timeout: 240_000 });
t.ok("all four photos were read", (await page.locator(".shot.ok").count()) === 4);
t.ok("no photo needs a question", (await page.locator(".shot.choose").count()) === 0);
t.ok("the group photo was cut down to you", (await page.locator(".shot img.cut").count()) === 1);
t.ok("a You mark on every photo", (await page.locator(".shot-who span").count()) === 4);
t.ok("your face is shown as you", await page.locator(".you img").isVisible());
await shot("3-photos");

// the proof: the whole photo, with the whole of you lit
await page.locator(".shot:has(img.cut) .shot-who").click();
const light = page.locator(".who-photo .bl-box");
await light.waitFor();
await page.locator(".sheet.on").waitFor();
await quiet(page);
const lit = await page.evaluate(() => {
  const p = document.querySelector(".who-photo").getBoundingClientRect(), b = document.querySelector(".who-photo .bl-box").getBoundingClientRect();
  return { w: b.width / p.width, h: b.height / p.height, cx: (b.left + b.width / 2 - p.left) / p.width, top: (b.top - p.top) / p.height };
});
t.ok("the highlight covers a whole body, not a face", lit.h > 0.6 && lit.w > 0.15 && lit.w < 0.6, JSON.stringify(lit));
t.ok("the highlight is on the person in the middle", lit.cx > 0.35 && lit.cx < 0.7, JSON.stringify(lit));
t.ok("the others can still be tapped", (await page.locator(".who-face").count()) === 3);
t.ok("the proof sheet is on screen", await page.evaluate(() => getComputedStyle(document.querySelector(".sheet")).opacity === "1"));
t.ok("it says what the lit area means", /lit area is all that is read and kept/.test(await page.locator(".who-note").innerText()));
await shot("4-body-highlight");
await page.getByRole("button", { name: "Looks right" }).click();

// a solo photo shows the same proof
await page.locator(".shot-who").first().click();
await page.locator(".who-photo .bl-box").waitFor();
t.ok("a solo photo shows your whole body lit too", (await page.locator(".who-face").count()) === 0);
await page.getByRole("button", { name: "Looks right" }).click();

// ---- budget ----
await page.getByRole("button", { name: "Continue" }).click();
const read = page.getByRole("button", { name: "Read my 4 photos" });
t.ok("reading waits for a budget", await read.isDisabled());
await page.getByRole("button", { name: "₹1,500 to 3,000" }).click();
await page.getByRole("group", { name: "Top size" }).getByRole("button", { name: "L", exact: true }).click();
await shot("5-budget");
await read.click();

// ---- what Zero Q understood ----
await page.locator(".und").waitFor({ timeout: 120_000 });
await page.locator(".piece-grid img").first().waitFor();
t.ok("the AI was asked once", calls.join() === "profile", calls.join());
t.ok("it leads with the style", (await page.locator(".und-card.lead h2").innerText()) === "Sharp and simple");
t.ok("it says what you usually wear", (await page.locator("#und-wear + .und-lines li").count()) === 3);
t.ok("it shows your colours by name", (await page.locator(".und-sw li").count()) === 5);
const found = await page.locator(".und-card:has(#und-own) .piece-grid li").allInnerTexts();
t.ok("pieces from your photos are in the wardrobe", found.length === 7, found.join(" | "));
t.ok("a piece the photo does not show is left out", !found.includes("Dark jeans"));
t.ok("a piece seen twice is kept once", found.filter((n) => n === "Charcoal suit jacket").length === 1);
t.ok("your photos are shown", (await page.locator(".und .look").count()) >= 2);
await shot("6-understood", { fullPage: true });

// every piece has its own picture, cut from the right part of you
const pieces = await page.evaluate(async () => {
  const db = await new Promise((res, rej) => { const r = indexedDB.open("zeroq"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const all = (store) => new Promise((res) => { const r = db.transaction(store).objectStore(store).getAll(); r.onsuccess = () => res(r.result); });
  const get = (key) => new Promise((res) => { const r = db.transaction("blobs").objectStore("blobs").get(key); r.onsuccess = () => res(r.result); });
  const out = [];
  for (const i of (await all("items")).filter((x) => x.source === "photo")) {
    const b = await get(i.image);
    const blob = b instanceof Blob ? b : b?.blob;
    const bmp = blob ? await createImageBitmap(blob) : null;
    out.push({ name: i.name, category: i.category, look: i.look, w: bmp?.width ?? 0, h: bmp?.height ?? 0 });
  }
  return out;
});
t.ok("each piece has a picture", pieces.length === 7 && pieces.every((p) => p.w > 40 && p.h > 40), JSON.stringify(pieces));
const shoes = pieces.find((p) => p.category === "footwear");
t.ok("shoes are a short strip from the feet", !!shoes && shoes.h < shoes.w * 1.2, JSON.stringify(shoes));
t.ok("each piece remembers its photo", pieces.every((p) => Number.isInteger(p.look)));

// ---- into the app ----
await page.getByRole("button", { name: "Start shopping" }).click();
await page.locator(".tabbar2").waitFor();
await page.setViewportSize({ width: 400, height: 820 });
await page.getByRole("button", { name: "Wardrobe" }).click();
await page.locator(".looks-sec .look").first().waitFor();
await page.locator(".eqn-list").waitFor();
t.ok("Wardrobe opens with you, head to toe", (await page.locator(".looks-sec .look").count()) >= 2);
t.ok("the waist-up photo is left out of the row", (await page.locator(".looks-sec .look").count()) < 4);
t.ok("Wardrobe lists the pieces from your photos", (await page.locator(".eqn-list > *").count()) === 7);
await shot("7-wardrobe");
await page.locator(".looks-sec .look").first().click();
await page.locator(".look-sheet .piece-grid li").first().waitFor();
t.ok("a photo opens to the pieces found in it", (await page.locator(".look-sheet .piece-grid li").count()) === 3);
await page.locator(".sheet.on").waitFor();
await shot("8-look");
await page.keyboard.press("Escape");

await page.locator(".me-btn").click();
await page.locator(".und").waitFor();
t.ok("Me shows the same understanding", (await page.locator(".und-card.lead h2").innerText()) === "Sharp and simple");
await shot("9-me", { fullPage: true });

t.ok("no page errors", errors.length === 0, errors.join(" | "));
t.done();
await ctx.close();
