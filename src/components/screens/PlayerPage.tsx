"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import dynamic from "next/dynamic";
import { ChevronLeft } from "../ui/Icons";
import { PlayerSourcePicker } from "../ui/PlayerSourcePicker";
import { useTitleDetails } from "../../hooks/useTitleDetails";
import { useProviderPlayback } from "../../hooks/useProviderPlayback";
import { leavePlayer, playerHref } from "../../lib/playerNavigation";
import { recordRecentlyPlayed } from "../../lib/recentlyPlayed";
import { getTvSeason } from "../../api/details";
import type { AnimeAudio, IframePlaybackSettings, MediaType } from "../../lib/providers/types";
import { iframeReferrerPolicy, iframeSandbox } from "../../lib/providers/iframe";
import { ProviderFrame, providerFrameError } from "../ui/ProviderFrame";
import { AnimeMatchReviewPanel } from "../ui/AnimeMatchReview";

const DirectPlayer = dynamic(() => import("./DirectPlayer"), { ssr: false });
const animeAudioLabels: Record<AnimeAudio, string> = { sub: "Subbed / Original", dub: "Dubbed", original: "Provider-controlled" };

const TOUCH_LANDSCAPE = "(orientation: landscape) and (pointer: coarse) and (max-height: 600px)";
const TOUCH_PORTRAIT = "(orientation: portrait) and (pointer: coarse)";

function subscribeMedia(query: string) {
  return (notify: () => void) => {
    const media = window.matchMedia(query);
    media.addEventListener("change", notify);
    return () => media.removeEventListener("change", notify);
  };
}

const subscribeLandscape = subscribeMedia(TOUCH_LANDSCAPE);
const subscribePortrait = subscribeMedia(TOUCH_PORTRAIT);
const isTouchLandscape = () => window.matchMedia(TOUCH_LANDSCAPE).matches;
const isTouchPortrait = () => window.matchMedia(TOUCH_PORTRAIT).matches;
const serverMediaSnapshot = () => false;

type LockableOrientation = ScreenOrientation & { lock?: (orientation: "landscape") => Promise<void> };

// Keep the same player DOM mounted when expanding, so the iframe or
// direct video can continue playing without changing the source.
function PlayerViewport({ children }: { children: ReactNode }) {
  const viewport = useRef<HTMLDivElement>(null);
  const landscape = useSyncExternalStore(subscribeLandscape, isTouchLandscape, serverMediaSnapshot);
  const portrait = useSyncExternalStore(subscribePortrait, isTouchPortrait, serverMediaSnapshot);
  const [manual, setManual] = useState<boolean | null>(null);
  const expanded = manual ?? landscape;

  useEffect(() => {
    const host = viewport.current;
    if (!host) return;
    let ownFullscreen = false;
    let lockRequested = false;
    const dismiss = () => setManual(isTouchLandscape() ? false : null);
    const unlock = () => {
      if (!lockRequested) return;
      lockRequested = false;
      try { window.screen.orientation?.unlock?.(); } catch { /* optional API */ }
    };
    const onFullscreen = () => {
      const active = document.fullscreenElement;
      if (active && host.contains(active)) {
        if (active === host) ownFullscreen = true;
        const orientation = window.screen.orientation as LockableOrientation | undefined;
        if (!lockRequested && window.matchMedia("(pointer: coarse)").matches && orientation?.lock) {
          lockRequested = true;
          try { void orientation.lock("landscape").catch(() => {}); } catch { /* use viewport fallback */ }
        }
      } else {
        unlock();
        if (ownFullscreen) { ownFullscreen = false; dismiss(); }
      }
    };
    const media = window.matchMedia(TOUCH_LANDSCAPE);
    const onLandscapeChange = (event: MediaQueryListEvent) => {
      if (!event.matches) setManual(value => value === false ? null : value);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.fullscreenElement) dismiss();
    };
    document.addEventListener("fullscreenchange", onFullscreen);
    document.addEventListener("keydown", onKey);
    media.addEventListener("change", onLandscapeChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreen);
      document.removeEventListener("keydown", onKey);
      media.removeEventListener("change", onLandscapeChange);
      unlock();
      if (document.fullscreenElement === host) void document.exitFullscreen?.().catch(() => {});
    };
  }, []);

  function toggle() {
    const host = viewport.current;
    if (!host) return;
    if (expanded) {
      if (document.fullscreenElement === host) {
        void document.exitFullscreen?.().catch(() => {});
      } else {
        setManual(isTouchLandscape() ? false : null);
      }
      return;
    }
    setManual(true);
    // Safari on iPhone may reject element fullscreen and orientation lock.
    // The expanded layout still fills and rotates the available viewport.
    if (document.fullscreenEnabled && host.requestFullscreen) {
      try { void host.requestFullscreen().catch(() => {}); } catch { /* viewport fallback */ }
    }
  }

  const shell = expanded
    ? "fixed inset-0 z-[100] overflow-hidden bg-black"
    : "relative flex min-h-[min(240px,60dvh)] flex-1 flex-col";
  const layout = expanded
    ? portrait
      ? "absolute left-1/2 top-1/2 flex h-[100dvw] w-[100dvh] -translate-x-1/2 -translate-y-1/2 rotate-90 flex-col bg-black"
      : "absolute inset-0 flex flex-col bg-black"
    : "relative flex min-h-0 flex-1 flex-col gap-2";

  return <div ref={viewport} className={shell} data-cinema-expanded={expanded}>
    <div className={layout}>
      <button type="button" aria-label={expanded ? "Exit fullscreen" : "Fullscreen"} aria-pressed={expanded}
        className={expanded ? "absolute left-3 top-3 z-20 min-h-10 rounded-lg bg-black/80 px-3 text-xs font-semibold text-white ring-1 ring-white/30" : "cinema-secondary min-h-10 shrink-0 self-end"}
        onClick={toggle}>{expanded ? "Exit fullscreen" : "Fullscreen"}</button>
      <div className="relative flex min-h-0 flex-1 flex-col">{children}</div>
    </div>
  </div>;
}

function EmbedPlayer({ url, title, settings }: { url: string; title: string; settings: IframePlaybackSettings }) {
  const [loaded, setLoaded] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => { if (!loaded) setTimedOut(true); }, 15000);
    return () => clearTimeout(timer);
  }, [loaded, attempt]);
  return <div className="relative min-h-0 flex-1 rounded-xl overflow-hidden bg-black">
    <ProviderFrame key={attempt} title={title} url={url} settings={settings} onLoad={() => { setLoaded(true); setTimedOut(false); }} />
    {!loaded && !providerFrameError(url) && <div className="absolute inset-0 grid place-content-center bg-black/90 p-6 text-center" role="status">{timedOut ? <><p>Source did not respond in time.</p><button className="cinema-secondary mt-4" onClick={() => { setLoaded(false); setTimedOut(false); setAttempt(value => value + 1); }}>Retry Source</button></> : <p className="text-zinc-400">Loading external player…</p>}</div>}
  </div>;
}

export default function PlayerPage({ type: playbackType, id, season, episode }: { type: MediaType; id: number; season: number; episode: number }) {
  const router = useRouter();
  const details = useTitleDetails(id, playbackType);
  const isAnime = !!(details.data && !details.isError && "genres" in details.data && details.data.genres?.some(g => g.id === 16) && "original_language" in details.data && details.data.original_language === "ja");
  const playback = useProviderPlayback(playbackType, id, season, episode, isAnime, !!details.data);
  const matchReview = playback.animeReview && <AnimeMatchReviewPanel review={playback.animeReview} identity={{ type: playbackType, tmdbId: id, season, episode }} admin={playback.admin} onConfirmed={playback.refresh} />;
  const preferredAudio = playback.preferences.audioPreference;
  const selectedAudio = playback.selectedAnimeAudio;
  const playerKey = JSON.stringify([playbackType, id, season, episode, playback.selected?.id, playback.url, selectedAudio]);
  const audioUnavailable = (preferredAudio === "sub" || preferredAudio === "dub") && !playback.animeVariants.some(variant => variant.audio === preferredAudio || variant.audio === "original");
  const [neighbors, setNeighbors] = useState<{ previous?: string; next?: string }>({});
  const [marked, setMarked] = useState(false);
  const [markError, setMarkError] = useState("");
  const [reload, setReload] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const validEpisode = playbackType === "tv" && Number.isSafeInteger(season) && season > 0 && Number.isSafeInteger(episode) && episode > 0;

  useEffect(() => {
    const check = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", check);
    return () => document.removeEventListener("fullscreenchange", check);
  }, []);
  useEffect(() => {
    document.title = details.title ? `${details.title}${validEpisode ? ` · S${season} E${episode}` : ""} | Cinema` : "Player | Cinema";
  }, [details.title, validEpisode, season, episode]);
  useEffect(() => {
    setNeighbors({});
    if (!validEpisode) return;
    let cancelled = false;
    const load = async () => {
      const current = await getTvSeason(id, season);
      const episodes: number[] = (current.episodes ?? []).map((item: {episode_number: number}) => item.episode_number).sort((a: number, b: number) => a - b);
      const index = episodes.indexOf(episode);
      if (index < 0) return;
      const links: { previous?: string; next?: string } = {};
      if (index > 0) links.previous = playerHref("tv", id, season, episodes[index - 1]);
      if (index < episodes.length - 1) links.next = playerHref("tv", id, season, episodes[index + 1]);
      if (!cancelled) setNeighbors({ ...links });
      const numbers = details.seasonOptions.map(s => s.season_number).sort((a, b) => a - b);
      const seasonIndex = numbers.indexOf(season);
      if (index === 0 && seasonIndex > 0) {
        const prevSeason = numbers[seasonIndex - 1];
        const prev = await getTvSeason(id, prevSeason).catch(() => null);
        const last = Math.max(...(prev?.episodes ?? []).map((item: {episode_number: number}) => item.episode_number));
        if (Number.isFinite(last)) links.previous = playerHref("tv", id, prevSeason, last);
      }
      if (index === episodes.length - 1 && seasonIndex >= 0 && seasonIndex < numbers.length - 1) {
        const nextSeason = numbers[seasonIndex + 1];
        const next = await getTvSeason(id, nextSeason).catch(() => null);
        const first = Math.min(...(next?.episodes ?? []).map((item: {episode_number: number}) => item.episode_number));
        if (Number.isFinite(first)) links.next = playerHref("tv", id, nextSeason, first);
      }
      if (!cancelled) setNeighbors(links);
    };
    void load().catch(() => {});
    return () => { cancelled = true; };
  }, [id, season, episode, validEpisode, details.seasonOptions]);
  useEffect(() => { setMarked(false); setMarkError(""); }, [id, season, episode]);

  async function markWatched() {
    try {
      const response = await fetch("/api/progress", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: playbackType, id, season: validEpisode ? season : 0, episode: validEpisode ? episode : 0, position: 0, duration: 0, watched: true }) });
      if (!response.ok) throw new Error("Could not mark this title as watched.");
      await recordRecentlyPlayed(playbackType, id);
      setMarked(true);
    } catch (error) { setMarkError((error as Error).message); }
  }

  return <main className="fixed inset-0 flex flex-col overflow-y-auto bg-[#080910] text-white p-3 sm:p-5">
    <header className="flex min-h-14 shrink-0 items-center gap-3 pb-3">
      {!isFullscreen && <button type="button" className="cinema-icon shrink-0" aria-label="Back" onClick={() => leavePlayer(playbackType, id, season, episode, router)}><ChevronLeft /></button>}
      <div className="min-w-0 flex-1"><h1 className="truncate text-lg font-semibold">{details.title || "Player"}</h1>{validEpisode && <p className="text-xs text-zinc-400">Season {season} · Episode {episode}</p>}</div>
      {!isFullscreen && <PlayerSourcePicker providers={playback.providers} selectedId={playback.selected?.id ?? null} loading={playback.loading} onSelect={playback.select} />}
    </header>
    {isAnime && playback.animeVariants.length > 0 && <div className="flex flex-wrap items-center gap-3 pb-3 text-xs text-zinc-400">
      {playback.animeVariants.length > 1 ? <label className="flex items-center gap-2">Anime Audio<select className="cinema-input w-auto" value={playback.selectedAnimeAudio ?? ""} onChange={event => playback.selectAnimeAudio(event.target.value as AnimeAudio)}>{playback.animeVariants.map(variant => <option key={variant.audio} value={variant.audio}>{animeAudioLabels[variant.audio]}</option>)}</select></label> : <span>Anime Audio · {animeAudioLabels[playback.animeVariants[0].audio]}</span>}
      {audioUnavailable && <span role="status">{preferredAudio === "dub" ? "Dubbed" : "Subbed"} version unavailable from this source.</span>}
    </div>}
    {playback.loading || details.loading ? <div className="grid flex-1 place-items-center text-zinc-400" role="status">Loading player…</div> : playback.error ? <div className="grid flex-1 place-content-center gap-4 p-5 text-center"><p role="alert">{playback.error}</p><button className="cinema-secondary" onClick={() => void playback.refresh()}>Retry Sources</button></div> : playback.url && playback.selected ? (
      <PlayerViewport>{playback.selected.playbackMode === "embed" ? <EmbedPlayer key={`${playerKey}:${iframeSandbox(playback.selected)}:${iframeReferrerPolicy(playback.selected)}:${reload}`} title={details.title || "External player"} url={playback.url} settings={playback.selected} /> : <DirectPlayer key={playerKey} url={playback.url} provider={playback.selected} type={playbackType} season={season} episode={episode} id={id} preferences={{ ...playback.preferences, audioPreference: selectedAudio === "sub" || selectedAudio === "dub" ? selectedAudio : preferredAudio }} subtitleUrls={playback.animeSubtitleUrls} hasNext={!!neighbors.next} next={() => { if (neighbors.next) router.push(neighbors.next); }} />}</PlayerViewport>
    ) : <div className={`grid min-h-0 flex-1 ${matchReview ? "content-start" : "content-center"} justify-items-center gap-4 overflow-y-auto p-6 text-center`}>
      <h2 className="text-2xl font-semibold">{isAnime ? "Anime Source Resolution Failed" : "No Authorized Source Available"}</h2>
      <p className="max-w-md text-sm text-zinc-400">{playback.emptyReason ?? (isAnime ? `No playable source was resolved for ${validEpisode ? `season ${season}, episode ${episode}` : "this film"}.` : details.isError ? "TMDB could not load the title and no compatible source is available." : "Ask your administrator to configure an enabled provider supporting this title.")}</p>
      {playback.unavailableAnimeSources.length > 0 && <ul className="max-w-xl space-y-2 text-left text-sm text-zinc-300" aria-label="Source resolution errors">{playback.unavailableAnimeSources.map(source => <li key={source.provider.id}><span className="font-medium text-white">{source.provider.name}</span> · {source.unavailableReason}</li>)}</ul>}
      {matchReview}
      <button className="cinema-secondary" onClick={() => void playback.refresh()}>Retry Sources</button><Link href="/settings" className="cinema-primary">Settings</Link>
    </div>}
    {playback.url && isAnime && playback.unavailableAnimeSources.length > 0 && <details className="mt-2 max-h-[40vh] overflow-y-auto rounded-lg bg-white/5 p-2 text-xs text-zinc-400"><summary className="cursor-pointer">Unavailable Anime Sources ({playback.unavailableAnimeSources.length})</summary><ul className="my-2 space-y-1">{playback.unavailableAnimeSources.map(source => <li key={source.provider.id}><span className="font-medium text-zinc-200">{source.provider.name}</span> · {source.unavailableReason}</li>)}</ul>{matchReview}</details>}
    <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 pt-3">
      <div className="flex gap-2">{neighbors.previous && <Link className="cinema-secondary" href={neighbors.previous}>Previous Episode</Link>}{neighbors.next && <Link className="cinema-secondary" href={neighbors.next}>Next Episode</Link>}</div>
      {playback.selected?.playbackMode === "embed" && <div className="flex flex-wrap items-center gap-3"><p className="text-xs text-zinc-400">{playback.selected.iframePermissions.includes("allow-same-origin") ? "The provider’s origin is preserved. Its servers still control resource access." : "The iframe origin is isolated. Providers that require storage or origin-based requests need administrator-approved compatibility settings."}</p><button className="cinema-secondary" onClick={() => setReload(value => value + 1)}>Reload Source</button><button className="cinema-secondary" disabled={marked} onClick={() => void markWatched()}>{marked ? "Watched ✓" : "Mark Watched"}</button></div>}
      {markError && <p role="alert" className="text-xs text-red-300">{markError}</p>}
    </footer>
  </main>;
}
