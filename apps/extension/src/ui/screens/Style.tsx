import { useEffect, useState } from "react";
import { MemoryView } from "../components/MemoryView.tsx";
import { clearProfile, saveProfile, type StyleProfile } from "../../lib/profile.ts";
import { clearLooks } from "../../lib/looks.ts";
import { useMePhoto } from "../components/MePhoto.tsx";
import { Understood } from "../components/Understood.tsx";
import { Icon, Page, Switch, transition, useHud, useProfile } from "../components/kit.tsx";
import { Onboarding } from "./Setup.tsx";

export function Style({ trailing, onMode }: { trailing?: React.ReactNode; /** told when setup starts and ends, so the page can hide its bars */ onMode?: (onboarding: boolean) => void } = {}) {
  const profile = useProfile();
  // Stay in onboarding until "Start shopping", even after the profile is saved,
  // so the reveal gets its moment.
  const [onboarding, setOnboarding] = useState<boolean | null>(null);
  useEffect(() => {
    if (profile !== undefined && onboarding === null) setOnboarding(!profile);
  }, [profile]);
  useEffect(() => { onMode?.(!!onboarding); return () => onMode?.(false); }, [onboarding]);
  if (profile === undefined || onboarding === null) return null;
  if (onboarding || !profile) return <Onboarding onDone={() => transition(() => setOnboarding(false))} />;
  return <ProfileView p={profile} trailing={trailing} onRedo={() => transition(() => setOnboarding(true))} />;
}

function ProfileView({ p, onRedo, trailing }: { p: StyleProfile; onRedo: () => void; trailing?: React.ReactNode }) {
  const hud = useHud();
  const me = useMePhoto();
  return (
    <Page title="Me" trailing={trailing}>
      <div className="profile-hero">
        <div className="me-big">{me ? <img src={me} alt="You" /> : <Icon.person />}</div>
        <p className="meta">What Zero Q understood from your {p.photoCount} photos. Every answer is checked against this.</p>
      </div>
      <Understood p={p} />
      <MemoryView p={p} />
      <div className="group">
        <div className="row">
          <span className="grow">Use my build in advice</span>
          <Switch on={p.answers.useFrame} onChange={(v) => saveProfile({ ...p, answers: { ...p.answers, useFrame: v } })} label="Use my build in advice" />
        </div>
        <button className="row" onClick={onRedo}><span className="grow link">Redo with new photos</span><span className="chev">›</span></button>
        <button className="row" onClick={async () => { await clearLooks(); await clearProfile(); hud("Profile deleted"); }}><span className="grow danger-link">Delete profile and photos</span></button>
      </div>
      <p className="group-footer">Built from {p.photoCount} photos on {new Date(p.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "long" })}. Stored in this browser.</p>
    </Page>
  );
}
