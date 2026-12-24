"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { providerRequest } from "../../api/providers";
import type { AnimeEpisodeMapping, AnimeReleaseMapping, AnimeTitleMapping } from "../../lib/providers/anime";
import type { MediaType, Provider } from "../../lib/providers/types";
import { hasDedicatedAnime } from "../../lib/providers/templates";
import { playerHref } from "../../lib/playerNavigation";

type MappingList = { titles: AnimeTitleMapping[]; episodes: AnimeEpisodeMapping[]; releases: AnimeReleaseMapping[] };
type EpisodeDraft = Omit<AnimeEpisodeMapping, "providerOrigin" | "idType" | "numbering">;
const blankTitle: AnimeTitleMapping = { type: "tv", tmdbId: 0, season: 1, anilistId: null, malId: null, sourceSeason: null, firstEpisode: null, absoluteStart: null };
const blankEpisode: EpisodeDraft = { providerId: "", type: "tv", tmdbId: 0, season: 1, episode: 1, externalId: null, sourceSeason: 1, sourceEpisode: 1, available: true };
const secondary = "cinema-secondary text-xs";
const numberValue = (value: string) => value === "" ? null : Number(value);

function NumberField({ label, value, onChange, required = false }: { label: string; value: number | null; onChange: (value: number | null) => void; required?: boolean }) {
  return <label className="block text-xs text-zinc-300">{label}<input className="cinema-input mt-1" type="number" min={1} max={Number.MAX_SAFE_INTEGER} step={1} value={value ?? ""} onChange={event => onChange(numberValue(event.target.value))} required={required} inputMode="numeric" /></label>;
}

function IdentityFields({ type, tmdbId, season, onChange }: { type: MediaType; tmdbId: number; season: number; onChange: (value: { type: MediaType; tmdbId: number; season: number }) => void }) {
  return <div className="grid gap-3 sm:grid-cols-3">
    <label className="block text-xs text-zinc-300">TMDB Media Type<select className="cinema-input mt-1" value={type} onChange={event => { const next = event.target.value as MediaType; onChange({ type: next, tmdbId, season: next === "movie" ? 0 : 1 }); }}><option value="tv">TV Series</option><option value="movie">Movie</option></select></label>
    <NumberField label="TMDB Title ID" value={tmdbId || null} required onChange={value => onChange({ type, tmdbId: value ?? 0, season })} />
    {type === "tv" && <NumberField label="TMDB Season" value={season} required onChange={value => onChange({ type, tmdbId, season: value ?? 0 })} />}
  </div>;
}

export function AnimeMappingSettings({ providers }: { providers: Provider[] }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<MappingList>({ titles: [], episodes: [], releases: [] });
  const [title, setTitle] = useState<AnimeTitleMapping>(blankTitle);
  const [episode, setEpisode] = useState<EpisodeDraft>(blankEpisode);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState("");
  const animeProviders = providers.filter(hasDedicatedAnime);
  const selectedProvider = animeProviders.find(provider => provider.id === episode.providerId);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    providerRequest<MappingList>("/anime-mappings", { signal: controller.signal }).then(setData).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [open]);

  async function action(kind: "title" | "episode" | "release", mapping: unknown, method: "PUT" | "DELETE") {
    setBusy(true); setError(""); setMessage("");
    try {
      setData(await providerRequest<MappingList>("/anime-mappings", { method, body: { kind, mapping } }));
      setMessage(method === "PUT" ? "Anime mapping saved." : "Anime mapping removed.");
      setDeleting("");
      if (method === "PUT") { if (kind === "title") setTitle(blankTitle); else setEpisode({ ...blankEpisode, providerId: episode.providerId }); }
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  function saveEpisode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedProvider) { setError("Select a dedicated anime provider."); return; }
    void action("episode", { ...episode, sourceSeason: selectedProvider.animeNumbering === "absolute" ? null : episode.sourceSeason, idType: selectedProvider.animeIdType, numbering: selectedProvider.animeNumbering }, "PUT");
  }
  const identityLabel = (mapping: { type: MediaType; tmdbId: number; season: number; episode?: number }) => `TMDB ${mapping.type} ${mapping.tmdbId}${mapping.type === "tv" ? ` · S${mapping.season}${mapping.episode !== undefined ? ` E${mapping.episode}` : ""}` : ""}`;

  return <details className="rounded-xl border border-white/10 p-4" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer text-sm font-semibold">Anime Title & Episode Mappings</summary>
    <div className="mt-4 space-y-5">
      <p className="text-xs leading-relaxed text-zinc-400">Match the exact TMDB title and season to its verified AniList or MyAnimeList record. Each identifier system is independent. Provider-specific episode mappings override title and numbering mappings.</p>
      {error && <p role="alert" className="rounded-lg bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
      {message && <p role="status" className="text-xs text-green-300">{message}</p>}
      {data.releases.length > 0 && <div className="space-y-2"><h3 className="text-sm font-semibold">Confirmed releases</h3><ul className="space-y-2">{data.releases.map(mapping => {
        const identity = { type: mapping.type, tmdbId: mapping.tmdbId, season: mapping.season, firstTmdbEpisode: mapping.firstTmdbEpisode, lastTmdbEpisode: mapping.lastTmdbEpisode };
        const key = JSON.stringify(identity);
        return <li key={key} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/5 p-3"><div><p className="text-sm">{identityLabel(mapping)} · AniList {mapping.anilistId}</p><p className="text-xs text-zinc-400">{mapping.type === "movie" ? "Film" : `TMDB E${mapping.firstTmdbEpisode}–${mapping.lastTmdbEpisode} starts at AniList E${mapping.firstProviderEpisode}`}</p></div><button type="button" disabled={busy} className={secondary} onClick={() => deleting === key ? void action("release", identity, "DELETE") : setDeleting(key)}>{deleting === key ? "Confirm Remove" : "Remove"}</button></li>;
      })}</ul></div>}
      <form className="space-y-3 rounded-lg border border-white/10 p-3" onSubmit={event => { event.preventDefault(); void action("title", title, "PUT"); }}>
        <h3 className="text-sm font-semibold">Title / Season Mapping</h3>
        <IdentityFields {...title} onChange={identity => setTitle(current => ({ ...current, ...identity }))} />
        <div className="grid gap-3 sm:grid-cols-2">
          <NumberField label="AniList ID" value={title.anilistId} onChange={value => setTitle(current => ({ ...current, anilistId: value }))} />
          <NumberField label="MyAnimeList ID" value={title.malId} onChange={value => setTitle(current => ({ ...current, malId: value }))} />
          <NumberField label="Provider Season" value={title.sourceSeason} onChange={value => setTitle(current => ({ ...current, sourceSeason: value }))} />
          <NumberField label="First Provider Episode" value={title.firstEpisode} onChange={value => setTitle(current => ({ ...current, firstEpisode: value }))} />
          <NumberField label="Absolute Start Episode" value={title.absoluteStart} onChange={value => setTitle(current => ({ ...current, absoluteStart: value }))} />
        </div>
        <p className="text-xs text-zinc-400">The episode start number corresponds to episode 1 of the selected TMDB season. Leave numbering blank if a release needs individually mapped episodes.</p>
        <button className="cinema-primary text-xs" disabled={busy}>Save Title Mapping</button>
      </form>
      {data.titles.length > 0 && <ul className="space-y-2">{data.titles.map(mapping => {
        const key = `title:${mapping.type}:${mapping.tmdbId}:${mapping.season}`;
        return <li key={key} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/5 p-3"><div><p className="text-sm">{identityLabel(mapping)}</p><p className="text-xs text-zinc-400">{mapping.anilistId ? `AniList ${mapping.anilistId}` : "AniList unmapped"} · {mapping.malId ? `MAL ${mapping.malId}` : "MAL unmapped"}{mapping.absoluteStart ? ` · Absolute ${mapping.absoluteStart}` : ""}</p></div><div className="flex gap-2"><button type="button" className={secondary} onClick={() => setTitle(mapping)}>Edit</button><button type="button" className={secondary} disabled={busy} onClick={() => deleting === key ? void action("title", { type: mapping.type, tmdbId: mapping.tmdbId, season: mapping.season }, "DELETE") : setDeleting(key)}>{deleting === key ? "Confirm Remove" : "Remove"}</button></div></li>;
      })}</ul>}
      <form className="space-y-3 rounded-lg border border-white/10 p-3" onSubmit={saveEpisode}>
        <h3 className="text-sm font-semibold">Provider Episode Override</h3>
        <label className="block text-xs text-zinc-300">Dedicated Provider<select className="cinema-input mt-1" value={episode.providerId} required onChange={event => setEpisode(current => ({ ...current, providerId: event.target.value }))}><option value="">Choose a provider</option>{animeProviders.map(provider => <option key={provider.id} value={provider.id}>{provider.name}</option>)}</select></label>
        <IdentityFields {...episode} onChange={identity => setEpisode(current => ({ ...current, ...identity, episode: identity.type === "movie" ? 0 : Math.max(1, current.episode) }))} />
        <div className="grid gap-3 sm:grid-cols-2">
          {episode.type === "tv" && <NumberField label="TMDB Episode" value={episode.episode} required onChange={value => setEpisode(current => ({ ...current, episode: value ?? 0 }))} />}
          <label className="block text-xs text-zinc-300">{selectedProvider?.animeIdType === "provider" ? "Official Provider Episode ID" : "External Anime ID Override"}<input className="cinema-input mt-1" value={episode.externalId ?? ""} onChange={event => setEpisode(current => ({ ...current, externalId: event.target.value || null }))} required={selectedProvider?.animeIdType === "provider"} maxLength={160} autoComplete="off" /></label>
          {selectedProvider?.animeNumbering !== "absolute" && <NumberField label="Provider Season" value={episode.sourceSeason} required onChange={value => setEpisode(current => ({ ...current, sourceSeason: value }))} />}
          <NumberField label={selectedProvider?.animeNumbering === "absolute" ? "Absolute Episode" : "Provider Episode"} value={episode.sourceEpisode} required onChange={value => setEpisode(current => ({ ...current, sourceEpisode: value ?? 0 }))} />
        </div>
        <label className="flex items-center gap-2 text-xs text-zinc-300"><input type="checkbox" checked={episode.available} onChange={event => setEpisode(current => ({ ...current, available: event.target.checked }))} /> Episode is available from this provider</label>
        <button className="cinema-primary text-xs" disabled={busy || !selectedProvider}>Save Episode Mapping</button>
      </form>
      {data.episodes.length > 0 && <ul className="space-y-2">{data.episodes.map(mapping => {
        const key = `episode:${mapping.providerId}:${mapping.type}:${mapping.tmdbId}:${mapping.season}:${mapping.episode}`;
        const provider = providers.find(value => value.id === mapping.providerId);
        return <li key={key} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/5 p-3"><div><p className="text-sm">{provider?.name ?? "Provider"} · {identityLabel(mapping)}</p><p className="text-xs text-zinc-400">{mapping.idType} · {mapping.numbering === "season" ? `S${mapping.sourceSeason} ` : "Absolute "}E{mapping.sourceEpisode} · {mapping.available ? "Mapped" : "Unavailable"}</p></div><div className="flex flex-wrap gap-2"><Link href={playerHref(mapping.type, mapping.tmdbId, mapping.season, mapping.episode)} className={secondary}>Open Player</Link><button type="button" className={secondary} onClick={() => setEpisode({ providerId: mapping.providerId, type: mapping.type, tmdbId: mapping.tmdbId, season: mapping.season, episode: mapping.episode, externalId: mapping.externalId, sourceSeason: mapping.sourceSeason, sourceEpisode: mapping.sourceEpisode, available: mapping.available })}>Edit</button><button type="button" className={secondary} disabled={busy} onClick={() => deleting === key ? void action("episode", { providerId: mapping.providerId, type: mapping.type, tmdbId: mapping.tmdbId, season: mapping.season, episode: mapping.episode }, "DELETE") : setDeleting(key)}>{deleting === key ? "Confirm Remove" : "Remove"}</button></div></li>;
      })}</ul>}
    </div>
  </details>;
}
