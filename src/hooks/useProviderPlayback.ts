"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { listProviders, providerRequest } from "../api/providers";
import type { AnimeAudio, MediaType, Provider } from "../lib/providers/types";
import type { AnimeSourceResult } from "../lib/providers/anime";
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
  const preferenceKey = anime ? "providerAnime" : type === "movie" ? "providerMovie" : "providerTv";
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
      const [catalog, account]: [Omit<PlaybackData, "key" | "preferences" | "admin">, { preferences?: Preferences; user?: { role?: string } }] = await Promise.all([
        anime
          ? providerRequest<AnimeSourceResult>(`/anime?type=${type}&tmdbId=${tmdbId}&season=${season}&episode=${episode}`, { signal: current.signal }).then(result => ({ ...result, providers: result.sources.filter(source => source.unavailableReason === undefined).map(source => source.provider) }))
          : listProviders(current.signal).then(result => ({ sources: [], providers: result.providers })),
        fetch("/api/auth", { signal: current.signal }).then(r => r.json()),
      ]);
      if (current.signal.aborted) return;
      setData({ key, ...catalog, preferences: localPreferences(), admin: account.user?.role === "admin" });
      setFailure(null);
    } catch (error) {
      if (!current.signal.aborted) setFailure({ key, message: (error as Error).message });
    }
  }, [key, type, tmdbId, season, episode, anime, ready]);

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
  const preferred = preferences[preferenceKey];
  const matchingAudio = desired ? current?.sources.filter(source => source.unavailableReason === undefined).find(source => source.variants.some(variant => variant.audio === desired)) : undefined;
  const selected = anime
    ? eligible.find(provider => provider.id === (currentSelection?.id ?? preferred)) ?? matchingAudio?.provider ?? eligible[0] ?? null
    : selectProvider(eligible, type, currentSelection?.id ?? preferred);
  const source = anime ? current?.sources.find(entry => entry.provider.id === selected?.id) : undefined;
  const variants = source?.variants ?? [];
  const selectedVariant = variants.find(variant => variant.audio === (currentSelection?.audio ?? desired)) ?? variants[0];

  function select(id: string) {
    const provider = eligible.find(entry => entry.id === id);
    if (!provider) return;
    setSelection({ key, id: provider.id });
    saveLocalPreferences({ [preferenceKey]: provider.id });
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
    animeSubtitleUrls: selectedVariant?.subtitles, animeReview: current?.review, admin: current?.admin ?? false,
  };
}
