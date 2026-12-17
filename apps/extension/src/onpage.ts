import type { ToBackground } from "./lib/messages.ts";

/**
 * Shared by everything Zero Q draws on a web page (the pill, the score tag,
 * the photo tray): the colours, the typeface, and whether the side panel is
 * open. While the panel is open the page stays clear, because the answer is
 * already showing there.
 */

export const PAGE_FONT = `"ZQ Jakarta", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif`;

/**
 * Zero Q's colours, for a shadow root: white paper, near-black ink, blue for
 * Zero Q itself, lime for yes and coral for no. Text on lime or coral is
 * always ink. Dark values follow the device, like the panel does.
 */
export const PAGE_TOKENS = `
  :host { --paper: #ffffff; --mist: #f3f4f8; --ink: #11131a; --grey: #575d6e; --line: rgba(17,19,26,.1);
    --brand: #2b4bff; --on-brand: #ffffff; --go: #c9f23d; --no: #ff5a6e; --on-vivid: #11131a; --no-ink: #b3142d;
    --lift: 0 0 0 1px var(--line), 0 10px 28px rgba(17,19,26,.18);
    --f: ${PAGE_FONT}; --settle: cubic-bezier(.32,.72,0,1); --spring: cubic-bezier(.34,1.4,.5,1); }
  @media (prefers-color-scheme: dark) {
    :host { --paper: #212530; --mist: #2a2f3c; --ink: #f4f5f8; --grey: #a4abbb; --line: rgba(255,255,255,.12);
      --brand: #4a64ff; --no-ink: #ff9ba7;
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
