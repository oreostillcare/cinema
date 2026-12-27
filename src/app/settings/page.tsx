"use client";

import { useEffect, useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { getActiveProfile } from "@/lib/activeProfile";
import { localPreferences, saveLocalPreferences, preferenceDefaults } from "@/lib/browserActivity";
import { Navbar } from "@/components/layout/Navbar";
import { Attribution } from "@/components/layout/Attribution";

const ProviderSettings = dynamic(() => import("@/components/ui/ProviderSettings").then(m => m.ProviderSettings), { ssr: false });
const defaults = preferenceDefaults;

export default function SettingsPage() {
  const [user, setUser] = useState<{ username: string; role: string } | null>(null);
  const [hasProfile,setHasProfile]=useState(false);
  const [prefs, setPrefs] = useState(defaults);
  const [settings, setSettings] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setHasProfile(!!getActiveProfile());
    setPrefs(localPreferences());
    fetch("/api/auth", { signal: controller.signal }).then(async r => r.ok ? r.json() : null).then(data => setUser(data?.user ?? null)).catch(() => {});
    return () => controller.abort();
  }, []);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true);
    try { saveLocalPreferences(prefs); setFeedback("Preferences saved for this profile on this device."); }
    finally { setBusy(false); }
  }
  async function signOut() {
    const response = await fetch("/api/auth", { method: "DELETE" });
    if (response.ok) {
      window.location.replace("/");
    } else setFeedback("Could not sign out. Try again.");
  }
  return <><Navbar /><main className="cinema-content max-w-4xl">
    <h1 className="mb-6 text-3xl font-semibold">Settings</h1>
    <div className="space-y-5">
      <section className="cinema-panel flex flex-wrap items-center justify-between gap-4"><div><h2 className="text-lg font-semibold">Administrator</h2><p className="mt-1 text-sm text-zinc-400">{user ? `${user.username} · ${user.role}` : "Guest viewing · no account required"}</p></div>{user ? <button onClick={() => void signOut()} className="cinema-secondary">Sign Out</button> : <Link href="/login" className="cinema-secondary">Admin sign in</Link>}</section>
      <section className="cinema-panel flex items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">Profiles</h2><p className="mt-1 text-sm text-zinc-400">Switch profiles or manage the shared profile list.</p></div><Link href="/profiles" className="cinema-secondary">Profiles</Link></section>
      {hasProfile&&<form className="cinema-panel grid gap-4" onSubmit={submit}><h2 className="text-lg font-semibold">Playback Preferences</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm text-zinc-300">Preferred subtitles<select className="cinema-input mt-1" value={prefs.subtitleLanguage} onChange={e => setPrefs(p => ({ ...p, subtitleLanguage: e.target.value }))}><option value="off">Off</option><option value="en">English</option><option value="fil">Filipino</option></select></label>
          <label className="text-sm text-zinc-300">Subtitle size<select className="cinema-input mt-1" value={prefs.subtitleSize} onChange={e => setPrefs(p => ({ ...p, subtitleSize: e.target.value }))}><option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option></select></label>
          <label className="text-sm text-zinc-300">Subtitle appearance<select className="cinema-input mt-1" value={prefs.subtitleStyle} onChange={e => setPrefs(p => ({ ...p, subtitleStyle: e.target.value }))}><option value="standard">Standard</option><option value="contrast">High contrast</option><option value="yellow">Yellow text</option></select></label>
          <label className="text-sm text-zinc-300">Anime audio<select className="cinema-input mt-1" value={prefs.audioPreference} onChange={e => setPrefs(p => ({ ...p, audioPreference: e.target.value }))}><option value="original">Original audio</option><option value="sub">Japanese / subbed</option><option value="dub">English / dubbed</option></select></label>
          <label className="flex items-center gap-3 text-sm text-zinc-300"><input type="checkbox" checked={prefs.autoNext} onChange={e => setPrefs(p => ({ ...p, autoNext: e.target.checked }))} />Automatically play next episode</label>
          <label className="flex items-center gap-3 text-sm text-zinc-300"><input type="checkbox" checked={prefs.heroPreviews} onChange={e=>setPrefs(p=>({...p,heroPreviews:e.target.checked}))}/>Play muted featured previews</label>


        </div><p className="text-xs text-zinc-400">Preferences apply when supported by direct video or the selected source. Embedded players manage their own controls.</p><button type="submit" disabled={busy} className="cinema-primary justify-self-start">Save Preferences</button>
      </form>}
      {user?.role === "admin" && <><section className="cinema-panel"><h2 className="text-lg font-semibold">Authorized Providers</h2><p className="mt-2 mb-4 text-sm text-zinc-400">Shared across every profile. Enable providers only after confirming access and embedding rights and adding their origins to the server allowlist.</p><button className="cinema-secondary" onClick={() => setSettings(true)}>Manage Sources</button></section></>}
      {feedback && <p role="status" className="rounded-lg bg-white/5 p-4 text-sm">{feedback}</p>}
      <section className="cinema-panel"><h2 className="text-lg font-semibold">Privacy & About</h2><p className="mt-2 text-sm text-zinc-400">Your activity, saved titles and playback preferences stay in this browser under the chosen profile. Provider configuration and defaults are shared by all profiles. Profiles are not security boundaries. Clearing site data removes them. Cinema has no ads or analytics. External playback services may have their own advertising, privacy policies, and subscription requirements. Video travels directly to your browser.</p></section>
    </div>
    <Attribution />
  </main>{settings && <ProviderSettings onClose={() => { setSettings(false); }} />}</>;
}
