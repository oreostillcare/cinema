"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import dynamic from "next/dynamic";
import { ChevronLeft } from "../ui/Icons";
import { PlayerSourcePicker } from "../ui/PlayerSourcePicker";
import { useTitleDetails } from "../../hooks/useTitleDetails";
import { useProviderPlayback } from "../../hooks/useProviderPlayback";
import { leavePlayer, playerHref } from "../../lib/playerNavigation";
import { recordRecentlyPlayed } from "../../lib/recentlyPlayed";
import { getTvSeason } from "../../api/details";

const DirectPlayer = dynamic(() => import("./DirectPlayer"), { ssr: false });

function EmbedPlayer({ url, title }: { url: string; title: string }) {
  const [loaded, setLoaded] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => { if (!loaded) setTimedOut(true); }, 15000);
    return () => clearTimeout(timer);
  }, [loaded, attempt]);
  return <div className="relative min-h-0 flex-1 rounded-xl overflow-hidden bg-black">
    <iframe key={attempt} title={title} src={url} onLoad={() => { setLoaded(true); setTimedOut(false); }} className="h-full w-full" sandbox="allow-scripts allow-same-origin allow-presentation" referrerPolicy="no-referrer" allow="autoplay; fullscreen; picture-in-picture" allowFullScreen />
    {!loaded && <div className="absolute inset-0 grid place-content-center bg-black/90 p-6 text-center" role="status">{timedOut ? <><p>Source did not respond in time.</p><button className="cinema-secondary mt-4" onClick={() => { setLoaded(false); setTimedOut(false); setAttempt(value => value + 1); }}>Retry Source</button></> : <p className="text-zinc-400">Loading external player…</p>}</div>}
  </div>;
}

export default function PlayerPage() {
  const router = useRouter();
  const params = useParams<Record<string, string>>();
  const id = Number(params.id);
  const season = Number(params.season);
  const episode = Number(params.episode);
  const playbackType = params.type === "tv" ? "tv" : "movie";
  const details = useTitleDetails(Number.isFinite(id) ? id : NaN, playbackType);
  const isAnime = !!(details.data && !details.isError && "genres" in details.data && details.data.genres?.some(g => g.id === 16) && "original_language" in details.data && details.data.original_language === "ja");
  const playback = useProviderPlayback(playbackType, id, season, episode, isAnime);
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
      const numbers = details.seasonOptions.map(s => s.season_number).sort((a, b) => a - b);
      const seasonIndex = numbers.indexOf(season);
      if (index === 0 && seasonIndex > 0) {
        const prevSeason = numbers[seasonIndex - 1];
        const prev = await getTvSeason(id, prevSeason);
        const last = Math.max(...(prev.episodes ?? []).map((item: {episode_number: number}) => item.episode_number));
        if (Number.isFinite(last)) links.previous = playerHref("tv", id, prevSeason, last);
      }
      if (index === episodes.length - 1 && seasonIndex >= 0 && seasonIndex < numbers.length - 1) {
        const nextSeason = numbers[seasonIndex + 1];
        const next = await getTvSeason(id, nextSeason);
        const first = Math.min(...(next.episodes ?? []).map((item: {episode_number: number}) => item.episode_number));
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

  return <main className="fixed inset-0 flex flex-col bg-[#080910] text-white p-3 sm:p-5">
    <header className="flex min-h-14 items-center gap-3 pb-3">
      {!isFullscreen && <button type="button" className="cinema-icon shrink-0" aria-label="Back" onClick={() => leavePlayer(playbackType, id, season, episode, router)}><ChevronLeft /></button>}
      <div className="min-w-0 flex-1"><h1 className="truncate text-lg font-semibold">{details.title || "Player"}</h1>{validEpisode && <p className="text-xs text-zinc-400">Season {season} · Episode {episode}</p>}</div>
      {!isFullscreen && <PlayerSourcePicker providers={playback.providers} selectedId={playback.selected?.id ?? null} loading={playback.loading} onSelect={playback.select} />}
    </header>
    {playback.loading || details.loading ? <div className="grid flex-1 place-items-center text-zinc-400" role="status">Loading player…</div> : playback.error ? <div className="grid flex-1 place-content-center gap-4 p-5 text-center"><p role="alert">{playback.error}</p><button className="cinema-secondary" onClick={() => void playback.refresh()}>Retry Sources</button></div> : playback.url && playback.selected ? (
      playback.selected.playbackMode === "embed" ? <EmbedPlayer key={`${playback.url}:${reload}`} title={details.title || "External player"} url={playback.url} /> : <DirectPlayer key={playback.url} url={playback.url} provider={playback.selected} type={playbackType} season={season} episode={episode} id={id} preferences={playback.preferences} hasNext={!!neighbors.next} next={() => { if (neighbors.next) router.push(neighbors.next); }} />
    ) : <div className="grid flex-1 place-content-center gap-4 p-6 text-center"><h2 className="text-2xl font-semibold">No Authorized Source Available</h2><p className="max-w-md text-sm text-zinc-400">Ask your administrator to configure an enabled provider supporting this title.</p><Link href="/settings" className="cinema-primary justify-self-center">Settings</Link></div>}
    <footer className="flex flex-wrap items-center justify-between gap-2 pt-3">
      <div className="flex gap-2">{neighbors.previous && <Link className="cinema-secondary" href={neighbors.previous}>Previous Episode</Link>}{neighbors.next && <Link className="cinema-secondary" href={neighbors.next}>Next Episode</Link>}</div>
      {playback.selected?.playbackMode === "embed" && <div className="flex flex-wrap items-center gap-3"><p className="text-xs text-zinc-400">External player controls and availability vary by provider.</p><button className="cinema-secondary" onClick={() => setReload(value => value + 1)}>Reload Source</button><button className="cinema-secondary" disabled={marked} onClick={() => void markWatched()}>{marked ? "Watched ✓" : "Mark Watched"}</button></div>}
      {markError && <p role="alert" className="text-xs text-red-300">{markError}</p>}
    </footer>
  </main>;
}
