import { useEffect, useState } from "react";
import { DECISION_WORD, decisionFor, type Brief, type WardrobeItem } from "@zq/core";
import { HudProvider, Icon, ZQMark, transition, useProfile, useSettings, useWardrobe } from "./components/kit.tsx";
import { DataHomeSheet, FolderBanner, useFolderAutosave } from "./components/DataHome.tsx";
import { MePhoto } from "./components/MePhoto.tsx";
import { ScoreDot } from "./components/Outfit.tsx";
import { cachedRating } from "./components/Rating.tsx";
import { Searched } from "./screens/Searched.tsx";
import { Find, FindBar } from "./screens/Find.tsx";
import { Settings } from "./screens/Settings.tsx";
import { Style } from "./screens/Style.tsx";
import { ThisItem, useActiveProduct } from "./screens/ThisItem.tsx";
import { TryOnSheet, type Garment } from "./screens/TryOn.tsx";
import { Wardrobe } from "./screens/Wardrobe.tsx";

/**
 * Two tabs: Searched (everything you asked about, each with an outfit) and
 * Wardrobe (everything you own, each with an outfit). On a shop page the
 * "Should I buy this?" answer opens on top. "Find it for me" starts from the
 * top of Searched and is the only place that suggests things to buy. Your
 * profile and settings live behind your photo.
 */
type Tab = "searched" | "wardrobe";
type Over = null | "item" | "me" | "settings" | "find";
type Surface = "sidepanel" | "app";

export function App({ surface }: { surface: Surface }) {
  const wardrobe = useWardrobe();
  const profile = useProfile();
  const settings = useSettings();
  useFolderAutosave(settings);
  const hash = location.hash.slice(1);
  const [tab, setTab] = useState<Tab>(hash === "wardrobe" || hash === "today" ? "wardrobe" : "searched");
  const [over, setOver] = useState<Over>(hash === "settings" ? "settings" : hash === "find" ? "find" : hash === "style" || hash === "you" || hash === "setup" ? "me" : null);
  const [garment, setGarment] = useState<Garment | null>(null);
  const [findStart, setFindStart] = useState<Brief | undefined>();
  const active = useActiveProduct();
  const go = (t: Tab) => transition(() => (setTab(t), setOver(null)));
  const open = (o: Over) => transition(() => setOver(o));
  const tryItem = (i: WardrobeItem) => setGarment({ name: i.name, category: i.category, blobKey: i.image, itemKey: `wardrobe:${i.id}` });

  // A new pick (right-click or point) is a question: answer it straight away.
  useEffect(() => {
    if (surface === "sidepanel" && active.pick && Date.now() - active.pick.at < 15_000) setOver("item");
  }, [active.pick?.at]);
  // First run: build the profile before anything else.
  useEffect(() => {
    if (profile === null && over == null) setOver("me");
  }, [profile === null]);

  // First run: setup takes the whole page, no bars.
  const [onboarding, setOnboarding] = useState(false);
  const setup = over === "me" && (profile === null || onboarding);
  const now = surface === "sidepanel" && over !== "item" ? <NowCard active={active} onOpen={() => open("item")} /> : null;
  // The shop on the open tab, for "new for you at this brand"
  const [origin, setOrigin] = useState<string | undefined>();
  useEffect(() => {
    if (surface !== "sidepanel" || active.tabId == null) return setOrigin(undefined);
    chrome.tabs.get(active.tabId).then((t) => setOrigin(t.url && /^https?:/.test(t.url) ? new URL(t.url).origin : undefined), () => setOrigin(undefined));
  }, [active.tabId, active.product?.url]);

  return (
    <HudProvider>
      <div className={`shell two ${setup ? "setup-mode" : ""}`}>
        {!setup && <header className="topbar">
          {over && !(over === "me" && !profile) ? (
            <button className="back" onClick={() => open(over === "settings" && profile ? "me" : null)} aria-label="Back"><Icon.chevronLeft /><span>{over === "settings" && profile ? "Me" : tab === "wardrobe" ? "Wardrobe" : "Searched"}</span></button>
          ) : (
            <div className="brand"><ZQMark size={24} />Zero Q</div>
          )}
          <div className="top-actions">
            {over === "me" && profile && <button className="icon-btn" aria-label="Settings" onClick={() => open("settings")}><Icon.gear /></button>}
            {over == null && (
              <button className="me-btn" aria-label="You and settings" onClick={() => open("me")}>
                {profile ? <MePhoto size={36} /> : <Icon.face />}
              </button>
            )}
          </div>
        </header>}
        <main className="view">
          <FolderBanner />
          {wardrobe == null ? null : over === "item" ? (
            <ThisItem wardrobe={wardrobe} profile={profile} onTryOn={(g) => setGarment(g)} onFind={(b) => { setFindStart(b); open("find"); }} goWardrobe={() => go("wardrobe")} goStyle={() => open("me")} />
          ) : over === "me" ? (
            <Style onMode={setOnboarding} />
          ) : over === "settings" ? (
            <Settings wardrobe={wardrobe} surface={surface} />
          ) : over === "find" ? (
            <Find key={findStart ? JSON.stringify(findStart) : "find"} origin={origin} tabId={active.tabId} wardrobe={wardrobe} start={findStart} />
          ) : tab === "searched" ? (
            <Searched wardrobe={wardrobe} top={<>{profile && <FindBar onOpen={() => { setFindStart(undefined); open("find"); }} />}{now}</>} />
          ) : (
            <Wardrobe wardrobe={wardrobe} onTryOn={tryItem} top={now} />
          )}
        </main>
        {!setup && (over !== "me" || profile) ? (
          <nav className="tabbar2" aria-label="Sections">
            {(["searched", "wardrobe"] as Tab[]).map((t) => (
              <button key={t} className="tab2" aria-current={over == null && tab === t ? "page" : undefined} onClick={() => go(t)}>
                {t === "searched" ? <Icon.search /> : <Icon.hanger />}
                <span>{t === "searched" ? "Searched" : "Wardrobe"}</span>
              </button>
            ))}
          </nav>
        ) : null}
      </div>
      <TryOnSheet garment={garment} onClose={() => setGarment(null)} />
      <DataHomeSheet hold={!profile} />
    </HudProvider>
  );
}

/** The product on the open tab, one tap from its answer. */
function NowCard({ active, onOpen }: { active: ReturnType<typeof useActiveProduct>; onOpen: () => void }) {
  const p = active.product;
  const src = active.pick?.src ?? p?.images[0];
  if (!src) return null;
  const name = active.pick ? active.pick.alt || "The item you picked" : p?.name ?? "";
  const r = cachedRating(src);
  return (
    <button className="now-card" onClick={onOpen} aria-label={`Now viewing ${name}. ${r ? `Score ${r.score}.` : ""} Open the answer.`}>
      <span className="now-img"><img src={src} alt="" referrerPolicy="no-referrer" />{r && <ScoreDot n={r.score} />}</span>
      <span className="now-txt"><span className="now-k">On this page</span><b className="truncate">{name}</b></span>
      <span className="now-q">{r ? DECISION_WORD[decisionFor(r.score)] : "Should I buy it?"}</span>
    </button>
  );
}
