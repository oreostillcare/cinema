"use client";

import { useEffect, useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import { Navbar } from "@/components/layout/Navbar";
import { Attribution } from "@/components/layout/Attribution";
import { listProviders } from "@/api/providers";
import type { Provider } from "@/lib/providers/types";
import { hasDedicatedAnime } from "@/lib/providers/templates";

const ProviderSettings = dynamic(() => import("@/components/ui/ProviderSettings").then(m => m.ProviderSettings), { ssr: false });
const defaults = { subtitleLanguage: "off", subtitleSize: "medium", subtitleStyle: "standard", audioPreference: "original", autoNext: false, providerMovie: "", providerTv: "", providerAnime: "" };

export default function SettingsPage() {
  const [user, setUser] = useState<{ username: string; role: string } | null>(null);
  const [prefs, setPrefs] = useState(defaults);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [settings, setSettings] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/auth", { signal: controller.signal }).then(r => r.json()).then(data => { setUser(data.user); setPrefs({ ...defaults, ...data.preferences }); }).catch(() => {});
    listProviders(controller.signal).then(data => setProviders(data.providers)).catch(() => {});
    return () => controller.abort();
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>, method: "PATCH" | "PUT") {
    event.preventDefault(); setBusy(true); setFeedback("");
    const form = event.currentTarget;
    try {
      const response = await fetch("/api/auth", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(method === "PATCH" ? prefs : Object.fromEntries(new FormData(form))) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setFeedback(method === "PATCH" ? "Preferences saved." : "Viewer account created.");
      if (method === "PUT") form.reset();
    } catch (error) { setFeedback((error as Error).message); } finally { setBusy(false); }
  }
  async function signOut() {
    const response = await fetch("/api/auth", { method: "DELETE" });
    if (response.ok) {
      try { localStorage.removeItem("xalonstream:recentQueries"); } catch { /* Browser storage is optional. */ }
      window.location.replace("/login");
    } else setFeedback("Could not sign out. Try again.");
  }
  return <><Navbar /><main className="cinema-content max-w-4xl">
    <h1 className="mb-6 text-3xl font-semibold">Settings</h1>
    <div className="space-y-5">
      <section className="cinema-panel flex flex-wrap items-center justify-between gap-4"><div><h2 className="text-lg font-semibold">Account</h2><p className="mt-1 text-sm text-zinc-400">{user ? `${user.username} · ${user.role}` : "Loading account…"}</p></div><button onClick={() => void signOut()} className="cinema-secondary">Sign Out</button></section>
      <form className="cinema-panel grid gap-4" onSubmit={e => void submit(e, "PATCH")}><h2 className="text-lg font-semibold">Playback Preferences</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm text-zinc-300">Preferred subtitles<select className="cinema-input mt-1" value={prefs.subtitleLanguage} onChange={e => setPrefs(p => ({ ...p, subtitleLanguage: e.target.value }))}><option value="off">Off</option><option value="en">English</option><option value="fil">Filipino</option></select></label>
          <label className="text-sm text-zinc-300">Subtitle size<select className="cinema-input mt-1" value={prefs.subtitleSize} onChange={e => setPrefs(p => ({ ...p, subtitleSize: e.target.value }))}><option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option></select></label>
          <label className="text-sm text-zinc-300">Subtitle appearance<select className="cinema-input mt-1" value={prefs.subtitleStyle} onChange={e => setPrefs(p => ({ ...p, subtitleStyle: e.target.value }))}><option value="standard">Standard</option><option value="contrast">High contrast</option><option value="yellow">Yellow text</option></select></label>
          <label className="text-sm text-zinc-300">Anime audio<select className="cinema-input mt-1" value={prefs.audioPreference} onChange={e => setPrefs(p => ({ ...p, audioPreference: e.target.value }))}><option value="original">Original audio</option><option value="sub">Japanese / subbed</option><option value="dub">English / dubbed</option></select></label>
          <label className="flex items-center gap-3 text-sm text-zinc-300"><input type="checkbox" checked={prefs.autoNext} onChange={e => setPrefs(p => ({ ...p, autoNext: e.target.checked }))} />Automatically play next episode</label>
          {(["Movie", "Tv"] as const).map(kind => <label key={kind} className="text-sm text-zinc-300">Preferred {kind === "Tv" ? "TV" : "movie"} source<select className="cinema-input mt-1" value={prefs[`provider${kind}`]} onChange={e => setPrefs(p => ({ ...p, [`provider${kind}`]: e.target.value }))}><option value="">Use default</option>{providers.filter(p => kind === "Movie" ? p.movieTemplate : p.tvTemplate).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>)}
          <label className="text-sm text-zinc-300">Preferred anime source<select className="cinema-input mt-1" value={prefs.providerAnime} onChange={e => setPrefs(p => ({ ...p, providerAnime: e.target.value }))}><option value="">Use default</option>{providers.filter(p => hasDedicatedAnime(p) || p.animeEnabled).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        </div><p className="text-xs text-zinc-400">Preferences apply when supported by direct video or the selected source. Embedded players manage their own controls.</p><button type="submit" disabled={busy} className="cinema-primary justify-self-start">Save Preferences</button>
      </form>
      {user?.role === "admin" && <><section className="cinema-panel"><h2 className="text-lg font-semibold">Authorized Providers</h2><p className="mt-2 mb-4 text-sm text-zinc-400">Enable providers only after confirming access and embedding rights and adding their origins to the server allowlist.</p><button className="cinema-secondary" onClick={() => setSettings(true)}>Manage Sources</button></section><form className="cinema-panel grid gap-4" onSubmit={e => void submit(e, "PUT")}><h2 className="text-lg font-semibold">Add Viewer Account</h2><label className="text-sm">Username<input required minLength={3} maxLength={32} name="username" autoComplete="off" spellCheck={false} className="cinema-input mt-1" /></label><label className="text-sm">Password<input required minLength={12} maxLength={128} name="password" type="password" autoComplete="new-password" className="cinema-input mt-1" /></label><button type="submit" disabled={busy} className="cinema-primary justify-self-start">Create Account</button></form></>}
      {feedback && <p role="status" className="rounded-lg bg-white/5 p-4 text-sm">{feedback}</p>}
      <section className="cinema-panel"><h2 className="text-lg font-semibold">Privacy & About</h2><p className="mt-2 text-sm text-zinc-400">Cinema has no ads or analytics. External playback services may have their own advertising, privacy policies, and subscription requirements. Video travels directly to your browser.</p></section>
    </div>
    <Attribution />
  </main>{settings && <ProviderSettings onClose={() => { setSettings(false); void listProviders().then(data => setProviders(data.providers)).catch(() => {}); }} />}</>;
}
