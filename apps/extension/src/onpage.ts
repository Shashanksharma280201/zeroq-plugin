import type { ToBackground } from "./lib/messages.ts";

/**
 * Shared by everything Zero Q draws on a web page (the pill, the score tag,
 * the photo tray): the colours, the typeface, and whether the side panel is
 * open. While the panel is open the page stays clear, because the answer is
 * already showing there.
 */

export const PAGE_FONT = `"ZQ Jakarta", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif`;

/**
 * Zero Q's colours, for a shadow root: cool paper, slate ink, a quiet blue for
 * Zero Q itself, mint for yes and rose for no. Dark values follow the device,
 * like the panel does.
 */
export const PAGE_TOKENS = `
  :host { --paper: #ffffff; --mist: #ecf0f4; --ink: #1d2733; --grey: #556173; --line: rgba(29,39,51,.1);
    --brand: #3f6c9c; --on-brand: #ffffff; --go: #c3e6d6; --no: #f2ccd2; --on-fill: #1d2733; --no-ink: #8c2f42;
    --lift: 0 0 0 1px var(--line), 0 10px 28px rgba(29,39,51,.16);
    --f: ${PAGE_FONT}; --settle: cubic-bezier(.32,.72,0,1); --spring: cubic-bezier(.34,1.4,.5,1); }
  @media (prefers-color-scheme: dark) {
    :host { --paper: #242d38; --mist: #2c3643; --ink: #eef2f6; --grey: #a3aebb; --line: rgba(255,255,255,.12);
      --brand: #4a78a8; --go: #2d5a4a; --no: #6a2f3a; --on-fill: #eef2f6; --no-ink: #f0c2ca;
      --lift: 0 0 0 1px var(--line), 0 10px 28px rgba(0,0,0,.5); }
  }`;

let fontAsked = false;
/**
 * Brings Zero Q's typeface onto the page. The font file comes from the
 * extension as bytes, so nothing is fetched by the page and the page's own
 * rules about fonts do not get in the way. Until it arrives (or if it cannot)
 * the device's own font is used.
 */
export function pageFont(): void {
  if (fontAsked) return;
  fontAsked = true;
  chrome.runtime.sendMessage({ type: "font" } satisfies ToBackground).then((files: string[] | null) => {
    if (!files) return;
    // the main file, then the one that holds only the rupee sign
    return Promise.all(files.map((b64, i) => {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
      const face = new FontFace("ZQ Jakarta", bytes.buffer, { weight: "200 800", ...(i === 1 ? { unicodeRange: "U+20B9" } : {}) });
      return face.load().then(() => { document.fonts.add(face); });
    }));
  }).catch(() => {});
}

let open = false;
const watchers = new Set<(open: boolean) => void>();

export const panelOpen = () => open;
export function onPanel(fn: (open: boolean) => void): void {
  watchers.add(fn);
}
export function setPanelOpen(v: boolean): void {
  if (v === open) return;
  open = v;
  for (const fn of watchers) fn(open);
}
/** Asks once, at the start; after that the background says when it changes. */
export function watchPanel(): void {
  chrome.runtime.sendMessage({ type: "panel-state" } satisfies ToBackground).then((v) => setPanelOpen(v === true), () => {});
}
