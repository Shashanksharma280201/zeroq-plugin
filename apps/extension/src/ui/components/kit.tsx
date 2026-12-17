import { getMemory, onEvents } from "../../lib/events.ts";
import type { TasteMemory } from "@zq/core";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import type { WardrobeItem } from "@zq/core";
import { getBlob, listItems, onChange } from "../../lib/db.ts";
import { getSettings, onSettings, type Settings } from "../../lib/settings.ts";
import { getProfile, onProfile, type StyleProfile } from "../../lib/profile.ts";

// ---------- icons (drawn to sit next to SF Symbols) ----------

const s = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
export const Icon = {
  chevronLeft: () => (<svg viewBox="0 0 24 24" {...s} strokeWidth={2.2}><path d="M14.5 5.5 8 12l6.5 6.5"/></svg>),
  chevronRight: () => (<svg viewBox="0 0 24 24" {...s} strokeWidth={2.2}><path d="M9.5 5.5 16 12l-6.5 6.5"/></svg>),
  photos: () => (<svg viewBox="0 0 24 24" {...s}><rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.7"/><path d="m20.5 16-4.6-4.6a1.2 1.2 0 0 0-1.7 0L7 18.8"/></svg>),
  upload: () => (<svg viewBox="0 0 24 24" {...s}><path d="M12 15.5V4.5M7.5 9 12 4.5 16.5 9"/><path d="M4.5 15v3a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-3"/></svg>),
  group: () => (<svg viewBox="0 0 24 24" {...s}><circle cx="8" cy="8.5" r="2.6"/><circle cx="16.2" cy="9.3" r="2.2"/><path d="M3.2 19c.4-3 2.4-4.8 4.8-4.8s4.4 1.8 4.8 4.8M13.6 18.6c.3-2.2 1.4-3.6 2.8-3.9 2 .2 3.6 1.7 4 4.3"/></svg>),
  tag: () => (<svg viewBox="0 0 24 24" {...s}><path d="M3.5 12.6V4.8c0-.7.6-1.3 1.3-1.3h7.8c.35 0 .68.14.92.38l7.4 7.4a1.3 1.3 0 0 1 0 1.84l-7.8 7.8a1.3 1.3 0 0 1-1.84 0l-7.4-7.4a1.3 1.3 0 0 1-.38-.92Z"/><circle cx="8.2" cy="8.2" r="1.4"/></svg>),
  sun: () => (<svg viewBox="0 0 24 24" {...s}><circle cx="12" cy="12" r="4.2"/><path d="M12 2.8v2M12 19.2v2M4.6 4.6 6 6M18 18l1.4 1.4M2.8 12h2M19.2 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/></svg>),
  hanger: () => (<svg viewBox="0 0 24 24" {...s}><path d="M12 8.2V7.6a2.1 2.1 0 1 0-2.1-2.1"/><path d="M12 8.2 3.4 15.4c-.8.67-.33 1.98.72 1.98h15.76c1.05 0 1.52-1.31.72-1.98L12 8.2Z"/></svg>),
  gear: () => (<svg viewBox="0 0 24 24" {...s}><circle cx="12" cy="12" r="3"/><path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l1.9-1.5-1.9-3.3-2.3.9a7.5 7.5 0 0 0-2.6-1.5L14.1 2.6h-3.8l-.4 2.5a7.5 7.5 0 0 0-2.6 1.5l-2.3-.9-1.9 3.3 1.9 1.5a7.6 7.6 0 0 0 0 3l-1.9 1.5 1.9 3.3 2.3-.9a7.5 7.5 0 0 0 2.6 1.5l.4 2.5h3.8l.4-2.5a7.5 7.5 0 0 0 2.6-1.5l2.3.9 1.9-3.3-1.9-1.5Z"/></svg>),
  plus: () => (<svg viewBox="0 0 24 24" {...s} strokeWidth={2}><path d="M12 5v14M5 12h14"/></svg>),
  check: () => (<svg viewBox="0 0 24 24" {...s} strokeWidth={2.2}><circle cx="12" cy="12" r="9.5" strokeWidth={1.7}/><path d="m8 12.3 2.7 2.7L16.2 9.5"/></svg>),
  alert: () => (<svg viewBox="0 0 24 24" {...s}><circle cx="12" cy="12" r="9.5"/><path d="M12 7.5v5.5M12 16.4v.1"/></svg>),
  target: () => (<svg viewBox="0 0 24 24" {...s}><circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2.5"/><path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3"/></svg>),
  face: () => (<svg viewBox="0 0 24 24" {...s}><circle cx="12" cy="12" r="9.5"/><path d="M8.5 14.5c1 1.3 2.2 2 3.5 2s2.5-.7 3.5-2"/><path d="M9 9.5v.5M15 9.5v.5" strokeWidth={2.2}/></svg>),
  person: () => (<svg viewBox="0 0 24 24" {...s}><circle cx="12" cy="8" r="3.6"/><path d="M4.8 20.2c.9-3.7 3.6-5.6 7.2-5.6s6.3 1.9 7.2 5.6"/></svg>),
  expand: () => (<svg viewBox="0 0 24 24" {...s}><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg>),
  sparkle: () => (<svg viewBox="0 0 24 24" {...s}><path d="M12 3.5c.5 4.3 2.2 6 6.5 6.5-4.3.5-6 2.2-6.5 6.5-.5-4.3-2.2-6-6.5-6.5 4.3-.5 6-2.2 6.5-6.5Z"/><path d="M18.5 15.5c.2 1.6.9 2.3 2.5 2.5-1.6.2-2.3.9-2.5 2.5-.2-1.6-.9-2.3-2.5-2.5 1.6-.2 2.3-.9 2.5-2.5Z"/></svg>),
  search: () => (<svg viewBox="0 0 24 24" {...s} width={16} height={16}><circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.8-4.8"/></svg>),
  copy: () => (<svg viewBox="0 0 24 24" {...s}><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/></svg>),
  scale: () => (<svg viewBox="0 0 24 24" {...s}><path d="M12 4v16M7 20h10M5 7h14"/><path d="m5 7-2.5 6a2.5 2.5 0 0 0 5 0L5 7ZM19 7l-2.5 6a2.5 2.5 0 0 0 5 0L19 7Z"/></svg>),
  tee: () => (<svg viewBox="0 0 24 24" {...s}><path d="M8 4l4 2 4-2 5 4-2.5 3L16 9.5V20H8V9.5L5.5 11 3 8z"/></svg>),
  drop: () => (<svg viewBox="0 0 24 24" {...s}><path d="M12 3.5c3.5 4 5.5 6.8 5.5 9.5a5.500 5.500 0 0 1-11 0c0-2.700 2-5.500 5.500-9.500z"/></svg>),
  rupee: () => (<svg viewBox="0 0 24 24" {...s}><path d="M7.5 5h9M7.5 9h9M8 5c5.5 0 5.5 8 0 8h-.5l6.5 6.500"/></svg>),
  link: () => (<svg viewBox="0 0 24 24" {...s}><path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1"/><path d="M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/></svg>),
  star: () => (<svg viewBox="0 0 24 24" {...s}><path d="m12 3.800 2.500 5.200 5.700.800-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.800z"/></svg>),
  ruler: () => (<svg viewBox="0 0 24 24" {...s}><rect x="2.500" y="8" width="19" height="8" rx="1.500"/><path d="M6.500 8v3M10.200 8v4M13.800 8v3M17.500 8v4"/></svg>),
  fabric: () => (<svg viewBox="0 0 24 24" {...s}><path d="M4 7c2.700-2 5.300-2 8 0s5.300 2 8 0M4 12c2.700-2 5.300-2 8 0s5.300 2 8 0M4 17c2.700-2 5.300-2 8 0s5.300 2 8 0"/></svg>),
  tick: () => (<svg viewBox="0 0 24 24" {...s} strokeWidth={3}><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>),
  cross: () => (<svg viewBox="0 0 24 24" {...s} strokeWidth={3}><path d="M6 6l12 12M18 6L6 18"/></svg>),
  wave: () => (<svg viewBox="0 0 24 24" {...s} strokeWidth={2.6}><path d="M4 13c2.600-3.400 5-3.400 8 0s5.400 3.400 8 0"/></svg>),
  store: () => (<svg viewBox="0 0 24 24" {...s}><path d="M4 9.500 5.500 4.500h13L20 9.500M4 9.500v10h16v-10M4 9.500c0 1.500 1.200 2.500 2.700 2.500s2.600-1 2.600-2.500c0 1.500 1.200 2.500 2.700 2.500s2.700-1 2.700-2.500c0 1.500 1.100 2.500 2.600 2.500S20 11 20 9.500"/></svg>),
  bag: () => (<svg viewBox="0 0 24 24" {...s}><path d="M5 8h14l-1 12.2a1 1 0 0 1-1 .8H7a1 1 0 0 1-1-.8L5 8Z"/><path d="M9 10V6.5a3 3 0 0 1 6 0V10"/></svg>),
};

// ---------- data hooks ----------

export function useWardrobe(): WardrobeItem[] | null {
  const [items, setItems] = useState<WardrobeItem[] | null>(null);
  useEffect(() => {
    let live = true;
    const load = () => listItems().then((i) => live && setItems(i));
    load();
    const off = onChange(load);
    return () => {
      live = false;
      off();
    };
  }, []);
  return items;
}

/** The taste memory; null until there is any history. Reloads when it is rebuilt. */
export function useMemory(): TasteMemory | null {
  const [m, set] = useState<TasteMemory | null>(null);
  useEffect(() => {
    let live = true;
    const load = () => getMemory().then((x) => live && set(x));
    load();
    const off = onEvents((e) => e.kind === "memory" && load());
    return () => {
      live = false;
      off();
    };
  }, []);
  return m;
}

/** undefined while loading, null when there is no profile yet */
export function useProfile(): StyleProfile | null | undefined {
  const [p, set] = useState<StyleProfile | null | undefined>(undefined);
  useEffect(() => {
    getProfile().then(set);
    return onProfile(set);
  }, []);
  return p;
}

export function useSettings(): Settings | null {
  const [st, set] = useState<Settings | null>(null);
  useEffect(() => {
    getSettings().then(set);
    return onSettings(set);
  }, []);
  return st;
}

/** Object URL for a stored blob, revoked on unmount. */
export function useBlobUrl(key?: string, bump = 0): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!key) return setUrl(undefined);
    let u: string | undefined;
    let live = true;
    getBlob(key).then((b) => {
      if (!b || !live) return;
      u = URL.createObjectURL(b);
      setUrl(u);
    });
    return () => {
      live = false;
      if (u) URL.revokeObjectURL(u);
    };
  }, [key, bump]);
  return url;
}

export function ItemImg({ item, className }: { item: WardrobeItem; className?: string }) {
  const url = useBlobUrl(item.image);
  return url ? <img src={url} alt="" className={className} loading="lazy" draggable={false} /> : <div className={`${className ?? ""} ph`} aria-hidden />;
}

/** Run a state change inside a View Transition when the browser supports it. */
export function transition(fn: () => void) {
  const d = document as any;
  if (!d.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return fn();
  const t = d.startViewTransition(() => flushSync(fn));
  // On a slow computer the browser may give up on the animation. The change itself has still happened.
  for (const p of [t.ready, t.finished, t.updateCallbackDone]) p?.catch?.(() => {});
}

// ---------- page with large title ----------

/** The Zero Q mark: a Q drawn as one ring and a short stroke. */
/** The logo: a zero with a Q's tail, on Zero Q's blue. The same drawing as static/icons/logo.svg. */
export function ZQMark({ size = 22 }: { size?: number }) {
  return (
    <svg className="zq-mark" viewBox="0 0 64 64" width={size} height={size} aria-hidden fill="none">
      <rect width="64" height="64" rx="15" fill="#3F6C9C" />
      <circle cx="30" cy="30" r="14" stroke="#fff" strokeWidth={7.5} />
      <path d="M36 36 49.5 49.5" stroke="#3F6C9C" strokeWidth={13} strokeLinecap="round" />
      <path d="M38.5 38.5 49 49" stroke="#C3E6D6" strokeWidth={7.5} strokeLinecap="round" />
    </svg>
  );
}

/** Inside another screen (Today within Wardrobe): no big title, just the content. */
export const Embedded = createContext(false);

export function Page({ title, serif, subtitle, trailing, children }: { title: string; serif?: boolean; subtitle?: ReactNode; /** the page's one action, shown beside its title */ trailing?: ReactNode; children: ReactNode }) {
  if (useContext(Embedded)) return <div className="embedded">{children}</div>;
  return (
    <div className="content">
      <div className="page-head">
        <h1 className={serif ? "greeting" : "large-title"}>{title}</h1>
        {trailing}
      </div>
      {subtitle && <p className="subtitle">{subtitle}</p>}
      {children}
    </div>
  );
}

// ---------- segmented control with a sliding thumb ----------

export function Segmented<T extends string>({ options, value, onChange, label }: { options: Array<{ value: T; label: string }>; value: T; onChange: (v: T) => void; label: string }) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      <span className="seg-thumb" style={{ width: `calc((100% - 4px) / ${options.length})`, transform: `translateX(${idx * 100}%)` }} />
      {options.map((o) => (
        <button key={o.value} role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button className="switch" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />;
}

// ---------- sheet: springs up, drag down to dismiss ----------

export function Sheet({ open, onClose, title, right, children }: { open: boolean; onClose: () => void; title?: string; right?: ReactNode; children: ReactNode }) {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; dy: number; t: number } | null>(null);

  useLayoutEffect(() => {
    if (open) {
      setMounted(true);
      requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
    } else if (mounted) {
      setShown(false);
      const t = setTimeout(() => setMounted(false), 420);
      return () => clearTimeout(t);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [open, onClose]);

  const down = useCallback((e: React.PointerEvent) => {
    if (innerWidth >= 760) return;
    drag.current = { y: e.clientY, dy: 0, t: performance.now() };
    (e.target as Element).setPointerCapture?.(e.pointerId);
    ref.current?.classList.add("dragging");
  }, []);
  const move = useCallback((e: React.PointerEvent) => {
    if (!drag.current || !ref.current) return;
    const dy = e.clientY - drag.current.y;
    // rubber band upwards, free downwards
    drag.current.dy = dy > 0 ? dy : dy / 6;
    ref.current.style.setProperty("--drag", `${drag.current.dy}px`);
  }, []);
  const up = useCallback(() => {
    const d = drag.current;
    drag.current = null;
    const el = ref.current;
    if (!d || !el) return;
    el.classList.remove("dragging");
    const v = d.dy / Math.max(1, performance.now() - d.t);
    if (d.dy > 120 || v > 0.6) onClose();
    el.style.setProperty("--drag", "0px");
  }, [onClose]);

  if (!mounted) return null;
  // On the page's own layer, so a tall sheet covers the top bar and the tab bar instead of sliding under them.
  return createPortal(
    <>
      <div className={`backdrop ${shown ? "on" : ""}`} onClick={onClose} />
      <div ref={ref} className={`sheet ${shown ? "on" : ""}`} role="dialog" aria-modal="true" aria-label={title}>
        <div onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <div className="grabber" />
          <div className="sheet-bar">
            <button className="btn plain" onClick={onClose} style={{ justifySelf: "start" }}>Close</button>
            <span className="t">{title}</span>
            <span className="r">{right}</span>
          </div>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </>,
    document.body,
  );
}

// ---------- HUD ----------

type Hud = (text: string, kind?: "ok" | "err") => void;
const HudCtx = createContext<Hud>(() => {});
export const useHud = () => useContext(HudCtx);

export function HudProvider({ children }: { children: ReactNode }) {
  const [h, setH] = useState<{ text: string; kind: "ok" | "err"; on: boolean }>({ text: "", kind: "ok", on: false });
  const timer = useRef<number>();
  const show = useCallback<Hud>((text, kind = "ok") => {
    clearTimeout(timer.current);
    setH({ text, kind, on: true });
    timer.current = window.setTimeout(() => setH((x) => ({ ...x, on: false })), 2200);
  }, []);
  return (
    <HudCtx.Provider value={show}>
      {children}
      <div className={`hud ${h.on ? "on" : ""} ${h.kind === "err" ? "err" : ""}`} role="status" aria-live="polite">
        {h.kind === "err" ? <Icon.alert /> : <Icon.check />}
        {h.text}
      </div>
    </HudCtx.Provider>
  );
}

export function money(n?: number, c?: string): string {
  if (n == null) return "";
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: c || "INR", maximumFractionDigits: 0 }).format(n);
  } catch {
    return `${c ?? ""} ${n}`.trim();
  }
}

/** Display colours for the basic colour names used across Zero Q. */
export const SWATCH: Record<string, string> = {
  black: "#1d1d1f", white: "#ffffff", grey: "#8e8e93", navy: "#1f2a5a", blue: "#3a7bd5", denim: "#3d5a8a",
  beige: "#d6c3a0", cream: "#f3ead6", brown: "#7a5232", olive: "#6b7340", green: "#3f9b5a", maroon: "#7a1f30",
  red: "#d93a3a", pink: "#f09ab4", purple: "#8e5cc8", yellow: "#f2c94c", orange: "#f08a3a",
};
