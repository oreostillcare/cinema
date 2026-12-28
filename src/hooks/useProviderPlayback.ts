"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { listProviders, providerRequest } from "../api/providers";
import type { AnimeAudio, MediaType, Provider } from "../lib/providers/types";
import type { AnimeSourceResult, AnimeViewerChoice } from "../lib/providers/anime";
import { activityPrefix } from "../lib/activeProfile";
import { localPreferences, saveLocalPreferences } from "../lib/browserActivity";
import { compatibleProviders, resolveTemplate, selectProvider } from "../lib/providers/templates";

type Preferences = {
  subtitleLanguage?: string;
  subtitleSize?: string;
  subtitleStyle?: string;
  audioPreference?: string;
  autoNext?: boolean;
  providerMovie?: string;
  providerTv?: string;
  providerAnime?: string;
};

type PlaybackData = AnimeSourceResult & { key: string; providers: Provider[]; preferences: Preferences; admin: boolean };
type Selection = { key: string; id: string; audio?: AnimeAudio };

export function useProviderPlayback(type: MediaType, tmdbId: number, season: number, episode: number, anime: boolean, ready: boolean) {
  const key = JSON.stringify([type, tmdbId, season, episode, anime]);
  const releaseKey = `${activityPrefix()}anime-release:${type}:${tmdbId}:${season}`;
  const episodeKey = `${releaseKey}:${episode}`;
  const choiceRef = useRef<{ key: string; choice: AnimeViewerChoice } | null>(null);
  const [data, setData] = useState<PlaybackData | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  const controller = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    if (!ready) return;
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    try {
      let choice = choiceRef.current?.key === episodeKey ? choiceRef.current.choice : undefined;
      if (anime && !choice) try {
        choice = JSON.parse(sessionStorage.getItem(episodeKey) ?? sessionStorage.getItem(releaseKey) ?? "null") ?? undefined;
      } catch { /* Storage may be unavailable in private browsing. */ }
      const params = new URLSearchParams({ type, tmdbId: String(tmdbId), season: String(season), episode: String(episode) });
      if (choice) {
        params.set("candidateId", String(choice.anilistId));
        if (choice.providerEpisode !== undefined) params.set("candidateEpisode", String(choice.providerEpisode));
      }
      const [catalog, account]: [Omit<PlaybackData, "key" | "preferences" | "admin">, { preferences?: Preferences; user?: { role?: string } }] = await Promise.all([
        anime
          ? providerRequest<AnimeSourceResult>(`/anime?${params}`, { signal: current.signal }).then(result => ({ ...result, providers: result.sources.filter(source => source.unavailableReason === undefined).map(source => source.provider) }))
          : listProviders(current.signal).then(result => ({ sources: [], providers: result.providers })),
        fetch("/api/auth", { signal: current.signal }).then(r => r.json()),
      ]);
      if (current.signal.aborted) return;
      setData({ key, ...catalog, preferences: localPreferences(), admin: account.user?.role === "admin" });
      setFailure(null);
    } catch (error) {
      if (!current.signal.aborted) setFailure({ key, message: (error as Error).message });
    }
  }, [key, type, tmdbId, season, episode, anime, ready, episodeKey, releaseKey]);

  useEffect(() => {
    void refresh();
    const onFocus = () => { void refresh(); };
    const onVisibility = () => { if (document.visibilityState === "visible") void refresh(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => { controller.current?.abort(); window.removeEventListener("focus", onFocus); document.removeEventListener("visibilitychange", onVisibility); };
  }, [refresh]);

  const current = data?.key === key ? data : null;
  const currentSelection = selection?.key === key ? selection : null;
  const eligible = compatibleProviders(current?.providers ?? [], type, anime);
  const preferences = current?.preferences ?? {};
  const desired = preferences.audioPreference === "dub" ? "dub" : preferences.audioPreference === "sub" ? "sub" : undefined;
  const selected = anime
    ? eligible.find(provider => provider.id === currentSelection?.id) ?? eligible.find(provider => provider.isDefault) ?? eligible[0] ?? null
    : selectProvider(eligible, type, currentSelection?.id);
  const source = anime ? current?.sources.find(entry => entry.provider.id === selected?.id) : undefined;
  const variants = source?.variants ?? [];
  const selectedVariant = variants.find(variant => variant.audio === (currentSelection?.audio ?? desired)) ?? variants[0];

  async function chooseAnimeRelease(choice: AnimeViewerChoice) {
    choiceRef.current = { key: episodeKey, choice };
    try {
      // Explicit episode numbers apply only to this episode. Confirmed ranges
      // can be tried again on another episode if the server verifies coverage.
      sessionStorage.setItem(choice.providerEpisode === undefined ? releaseKey : episodeKey, JSON.stringify(choice));
      if (choice.providerEpisode === undefined) sessionStorage.removeItem(episodeKey);
    } catch { /* In-memory selection still works for the current episode. */ }
    await refresh();
  }

  function select(id: string) {
    const provider = eligible.find(entry => entry.id === id);
    if (!provider) return;
    setSelection({ key, id: provider.id });
  }

  function selectAnimeAudio(audio: AnimeAudio) {
    if (selected && variants.some(variant => variant.audio === audio)) { setSelection({ key, id: selected.id, audio }); saveLocalPreferences({audioPreference: audio}); }
  }

  let url: string | null = selectedVariant?.url ?? null;
  let urlError = "";
  if (!anime && selected) try {
    url = resolveTemplate((type === "movie" ? selected.movieTemplate : selected.tvTemplate)!, type, { tmdbId, season, episode });
  } catch (error) { urlError = (error as Error).message; }

  const error = failure?.key === key ? failure.message : urlError;
  return {
    providers: eligible, selected, select, url, error, loading: !current && !error, refresh, preferences, emptyReason: current?.emptyReason,
    animeVariants: variants, selectedAnimeAudio: selectedVariant?.audio, selectAnimeAudio,
    unavailableAnimeSources: current?.sources.filter(entry => entry.variants.length === 0) ?? [],
    chooseAnimeRelease, animeSubtitleUrls: selectedVariant?.subtitles, animeReview: current?.review, admin: current?.admin ?? false,
  };
}
