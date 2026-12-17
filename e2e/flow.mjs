/** Steps several tests share. */
import { GROUP, SOLO, photo } from "./photos.mjs";

/** Goes through setup with three solo photos and one group photo, and lands in the app. */
export async function runSetup(page, url) {
  await page.goto(url("app.html"));
  await page.getByRole("button", { name: "Set up Zero Q" }).click();
  await page.getByLabel("Gemini API key").fill("AIza-test-only"); // a made-up value, in this throwaway browser only
  await page.getByRole("button", { name: "Continue" }).click();
  await page.locator('input[type="file"]').setInputFiles([...SOLO, GROUP].map(photo));
  await page.waitForFunction(() => document.querySelectorAll(".shot:not(.add)").length === 4 && document.querySelectorAll(".shot.ok").length === 4 && document.querySelector(".shot img.cut") && !document.querySelector(".shot.found"), null, { timeout: 240_000 });
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "₹1,500 to 3,000" }).click();
  await page.getByRole("button", { name: "Read my 4 photos" }).click();
  await page.locator(".und").waitFor({ timeout: 180_000 });
  await page.getByRole("button", { name: "Start shopping" }).click();
  await page.locator(".tabbar2").waitFor();
}

/** Runs the accessibility checker on the page as it stands and returns what it found wrong. */
export async function axe(page, source) {
  await page.evaluate(source);
  const r = await page.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa"], resultTypes: ["violations"] }));
  return r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" ; ")}`);
}
