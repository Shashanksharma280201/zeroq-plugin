import { useEffect, useState } from "react";
import type { WardrobeItem } from "@zq/core";
import { getLooks } from "../../lib/looks.ts";
import { getOutfitPhotos, type StyleProfile } from "../../lib/profile.ts";
import { Icon, ItemImg, Sheet, useWardrobe } from "./kit.tsx";

/** One saved photo of you. */
export interface LookPhoto {
  index: number;
  url: string;
  /** true when it shows you from head to below the hips */
  full: boolean;
}

/** Your saved photos, each already cut down to you. Loads again when the profile is rebuilt. */
export function useLookPhotos(stamp?: string): LookPhoto[] {
  const [looks, setLooks] = useState<LookPhoto[]>([]);
  useEffect(() => {
    let live = true;
    let urls: string[] = [];
    Promise.all([getOutfitPhotos(), getLooks()]).then(([blobs, info]) => {
      if (!live) return;
      urls = blobs.map((b) => URL.createObjectURL(b));
      setLooks(urls.map((url, index) => ({ index, url, full: info[index]?.full ?? true })));
    });
    return () => { live = false; urls.forEach((u) => URL.revokeObjectURL(u)); };
  }, [stamp]);
  return looks;
}

/**
 * Your own photos, head to toe, in a row. Photos that stop at the waist are
 * left out when there are full-length ones to show. Tap one to see the pieces
 * Zero Q found in it.
 */
export function LookStrip({ looks, pieces }: { looks: LookPhoto[]; pieces: WardrobeItem[] }) {
  const [open, setOpen] = useState<LookPhoto | null>(null);
  const full = looks.filter((l) => l.full);
  const shown = full.length ? full : looks;
  if (!shown.length) return null;
  const from = (l: LookPhoto) => pieces.filter((p) => p.look === l.index);
  return (
    <>
      <div className="looks" role="list" aria-label="Photos of you">
        {shown.map((l) => {
          const n = from(l).length;
          return (
            <button role="listitem" key={l.index} className="look" onClick={() => setOpen(l)} aria-label={`Photo ${l.index + 1} of you${n ? `, ${n} ${n === 1 ? "piece" : "pieces"} found` : ""}`}>
              <img src={l.url} alt="" />
              {n > 0 && <span className="look-n"><Icon.hanger />{n}</span>}
            </button>
          );
        })}
      </div>
      <Sheet open={!!open} onClose={() => setOpen(null)} title="From this photo">
        {open && (
          <div className="look-sheet">
            <img className="look-big" src={open.url} alt="You in this outfit" />
            {from(open).length ? <PieceGrid pieces={from(open)} /> : <p className="hint center">No separate pieces could be cut from this photo.</p>}
          </div>
        )}
      </Sheet>
    </>
  );
}

function PieceGrid({ pieces }: { pieces: WardrobeItem[] }) {
  return (
    <ul className="piece-grid">
      {pieces.map((i) => <li key={i.id}><ItemImg item={i} /><span>{i.name}</span></li>)}
    </ul>
  );
}

/**
 * What Zero Q understood from your photos, in the order a person would say it:
 * what you usually wear, your colours, what you go for, what suits you, and
 * the clothes it found. Shown at the end of setup and again in Me.
 */
export function Understood({ p }: { p: StyleProfile }) {
  const wardrobe = useWardrobe();
  const looks = useLookPhotos(p.updatedAt ?? p.createdAt);
  const pieces = (wardrobe ?? []).filter((i) => i.source === "photo");
  const wears = p.wears.length ? p.wears : p.likes.slice(0, 3);
  return (
    <div className="und">
      <section className="und-card lead" aria-labelledby="und-style">
        <h2 id="und-style">{p.styleName}</h2>
        <p>{p.summary}</p>
        {p.styleWords.length > 0 && <div className="und-words">{p.styleWords.map((w) => <span key={w}>{w}</span>)}</div>}
      </section>

      {wears.length > 0 && (
        <section className="und-card" aria-labelledby="und-wear">
          <h3 id="und-wear">You usually wear</h3>
          <ul className="und-lines">{wears.map((w) => <li key={w}><Icon.tick />{w}</li>)}</ul>
          <LookStrip looks={looks} pieces={pieces} />
        </section>
      )}

      {p.palette.best.length > 0 && (
        <section className="und-card" aria-labelledby="und-col">
          <h3 id="und-col">Your colours <span>{p.undertone} undertone</span></h3>
          <ul className="und-sw">{p.palette.best.map((s) => <li key={s.hex + s.name}><i style={{ background: s.hex }} />{s.name}</li>)}</ul>
          {p.palette.avoid.length > 0 && <p className="und-avoid">Go easy on {p.palette.avoid.map((s) => s.name.toLowerCase()).join(", ")}.</p>}
        </section>
      )}

      <section className="und-card split" aria-label="What you go for and what you skip">
        <div><h3>You go for</h3><ul className="und-lines">{p.likes.map((x) => <li key={x}><Icon.tick />{x}</li>)}</ul></div>
        {p.dislikes.length > 0 && <div><h3>You skip</h3><ul className="und-lines skip">{p.dislikes.map((x) => <li key={x}><Icon.cross />{x}</li>)}</ul></div>}
      </section>

      {p.answers.useFrame && p.frame && (
        <section className="und-card" aria-labelledby="und-fit">
          <h3 id="und-fit">What suits you <span>{p.frame}</span></h3>
          <ul className="und-lines">{[...p.flatters, ...p.fits].map((x) => <li key={x}><Icon.tick />{x}</li>)}</ul>
        </section>
      )}

      {pieces.length > 0 && (
        <section className="und-card" aria-labelledby="und-own">
          <h3 id="und-own">Found in your photos <span>{pieces.length} {pieces.length === 1 ? "piece" : "pieces"}, now in your wardrobe</span></h3>
          <PieceGrid pieces={pieces} />
          <p className="und-avoid">New pieces you ask about are matched against these.</p>
        </section>
      )}
    </div>
  );
}
