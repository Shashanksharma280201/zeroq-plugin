/**
 * The side panel on a store, in a real browser with the built extension:
 * "Should I buy this?" on a product page, matched against the wardrobe that
 * came from your photos, then Find it for me. Runs the accessibility checker
 * on each screen.
 *
 *   npm run build && node e2e/panel.e2e.mjs [light|dark]
 */
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { ROOT, boot, checks, quiet } from "./boot.mjs";
import { axe, runSetup } from "./flow.mjs";
import { mockAI } from "./mock-ai.mjs";
import { startStore } from "./store.mjs";

const scheme = process.argv[2] === "dark" ? "dark" : "light";
const OUT = join(ROOT, "e2e/out");
mkdirSync(OUT, { recursive: true });
const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const t = checks(`panel (${scheme})`);
const store = await startStore();
const { ctx, worker, url } = await boot({ scheme });
const calls = await mockAI(ctx);
const errors = [];

const setup = await ctx.newPage();
await runSetup(setup, url);
await setup.close();

// ---- a product page on the store ----
const shop = await ctx.newPage();
await shop.goto(`${store.origin}/products/blue-denim-jacket`);
await shop.waitForTimeout(1500);
const tabId = await worker.evaluate(async (o) => (await chrome.tabs.query({})).find((x) => x.url?.startsWith(o))?.id, store.origin);
t.ok("the store tab is found", Number.isInteger(tabId));
await shop.screenshot({ path: join(OUT, `p0-store-${scheme}.png`) });

// ---- the panel, pinned to that tab ----
const page = await ctx.newPage();
page.on("pageerror", (e) => errors.push(e.message));
await page.setViewportSize({ width: 400, height: 820 });
await page.goto(url(`sidepanel.html?tab=${tabId}`));
const shot = async (name, opts = {}) => { await quiet(page); await page.screenshot({ path: join(OUT, `${name}-${scheme}.png`), ...opts }); };
const clean = async (label) => { await quiet(page); const v = await axe(page, AXE); t.ok(`${label}: no accessibility errors`, v.length === 0, v.join(" | ")); };

await page.locator(".now-card").waitFor();
t.ok("Searched offers one way to find and one answer for this page", (await page.locator(".find-bar").count()) === 1 && (await page.locator(".now-card").count()) === 1);
await shot("p1-searched-empty");
await clean("Searched");

// ---- Should I buy this? ----
await page.locator(".now-card").click();
await page.locator(".vcard.buy, .vcard.wait, .vcard.skip").waitFor({ timeout: 60_000 });
t.ok("the AI was asked about this one piece", calls.filter((c) => c === "item").length === 1, calls.join());
const word = await page.locator(".v-word").innerText();
t.ok("it answers Buy it", /Buy it/.test(word), word);
t.ok("the answer card is the yes card", await page.locator(".vcard.buy").count() === 1);
const card = await page.evaluate(() => {
  const lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const c = document.querySelector(".vcard.buy"), bg = getComputedStyle(c).backgroundColor, word = getComputedStyle(c.querySelector(".v-word")).color;
  const fill = document.createElement("i"); fill.style.background = "var(--go-fill)"; document.body.append(fill);
  const token = getComputedStyle(fill).backgroundColor; fill.remove();
  const [hi, lo] = [lum(bg), lum(word)].sort((a, b) => b - a);
  return { bg, token, contrast: (hi + 0.05) / (lo + 0.05) };
});
t.ok("the card is the yes colour and its words read clearly on it", card.bg === card.token && card.contrast >= 7, JSON.stringify(card));
await page.getByRole("heading", { name: "Wear it with what you own" }).waitFor();
const pairs = await page.locator(".rail .pair .name").allInnerTexts();
t.ok("it pairs the piece with clothes from your photos", pairs.length >= 2, pairs.join(" | "));
t.ok("one main action", (await page.locator(".action-bar .btn.filled").count()) === 1);
await shot("p2-answer", { fullPage: true });
await clean("Should I buy this");

// ---- Find something better ----
await page.locator(".find-better").click();
await page.locator(".brief").waitFor();
const partsText = await page.locator(".brief-part b").allInnerTexts();
t.ok("Find opens on this kind of piece and your budget", /Jacket/.test(partsText[0]) && partsText[2] === "₹3,000", partsText.join(" | "));
const controls = await page.locator(".brief button, .brief input").count();
t.ok("the brief shows five controls, not forty", controls === 5, String(controls));
await shot("p3-find");
await page.locator(".brief-part").nth(1).click();
await page.locator("#brief-colour").waitFor();
t.ok("choices open one group at a time", (await page.locator(".brief-open").count()) === 1);
await shot("p4-find-colour");
await clean("Find");
await page.locator(".brief-part").nth(1).click();
await page.locator(".brief > .btn.filled").click();
await page.locator(".pick").waitFor({ timeout: 90_000 });
t.ok("Find ends on one pick", (await page.locator(".pick").count()) === 1);
const name = await page.locator(".pick h3").innerText();
t.ok("the pick fits the brief", /jacket/i.test(name), name);
t.ok("the piece you are already looking at is still offered or left out, never twice", (await page.locator(".pick, .opt").count()) <= 2);
await shot("p5-pick", { fullPage: true });
await clean("Find result");

// ---- surprise me ----
await page.getByRole("button", { name: "Change" }).click();
await page.locator(".brief-part").first().click();
await page.locator("#brief-what").getByRole("button", { name: "Jacket" }).click();
await page.locator(".brief-part").nth(2).click();
await page.locator("#brief-price").getByRole("button", { name: "Any", exact: true }).click();
t.ok("with nothing asked for, the button says Surprise me", (await page.locator(".brief > .btn.filled").innerText()) === "Surprise me");
await page.locator(".brief > .btn.filled").click();
await page.locator(".pick").waitFor({ timeout: 90_000 });
t.ok("Surprise me brings several pieces", (await page.locator(".opt").count()) >= 2);
t.ok("and names the search plainly", (await page.locator(".brief-done b").innerText()) === "Something new for you");
await shot("p6-surprise", { fullPage: true });

// ---- back on Searched ----
await page.locator(".topbar .back").click();
await page.locator(".eqn-list").waitFor();
t.ok("the piece you asked about is in Searched", (await page.locator(".eqn-list > *").count()) === 1);
t.ok("Find remembers what is waiting", /waiting/.test(await page.locator(".find-bar").innerText()));
await shot("p7-searched");
await clean("Searched with history");

await page.getByRole("button", { name: "Wardrobe" }).click();
await page.locator(".looks-sec .look").first().waitFor();
await clean("Wardrobe");
await shot("p8-wardrobe", { fullPage: true });
await page.locator(".eqn-list > *").first().click();
await page.locator(".sheet.on").waitFor();
await shot("p9-piece");
await clean("A wardrobe piece");
await page.keyboard.press("Escape");
await page.locator(".sheet").waitFor({ state: "detached" });
await page.getByRole("button", { name: "Add clothes" }).click();
await page.locator(".sheet.on").waitFor();
await shot("p10-add");
await clean("Add clothes");
await page.keyboard.press("Escape");
await page.locator(".sheet").waitFor({ state: "detached" });

await page.locator(".me-btn").click();
await page.locator(".und").waitFor();
await clean("Me");
await page.getByRole("button", { name: "Settings" }).click();
await page.getByRole("heading", { name: "Settings" }).waitFor();
await shot("p11-settings", { fullPage: true });
await clean("Settings");

t.ok("no page errors", errors.length === 0, errors.join(" | "));
t.done();
await ctx.close();
store.stop();
