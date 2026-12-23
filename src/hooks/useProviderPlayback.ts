"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { listProviders } from "../api/providers";
import type { MediaType, Provider } from "../lib/providers/types";
import { compatibleProviders, resolveTemplate, selectProvider } from "../lib/providers/templates";

export function useProviderPlayback(type: MediaType, tmdbId: number, season?: number, episode?: number, anime = false) {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [preferences, setPreferences] = useState<{ subtitleLanguage?: string; subtitleSize?: string; subtitleStyle?: string; audioPreference?: string; autoNext?: boolean }>({});
  const controller = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    controller.current?.abort();
    const current = new AbortController(); controller.current = current;
    try {
      const [data, account] = await Promise.all([listProviders(current.signal), fetch("/api/auth", { signal: current.signal }).then(r => r.json())]);
      const preferred = account.preferences?.[type === "movie" ? "providerMovie" : "providerTv"];
      const choices = data.providers.filter(p => !anime || p.animeEnabled);
      setPreferences(account.preferences ?? {});
      setProviders(choices);
      setSelectedId(id => selectProvider(choices, type, id ?? preferred)?.id ?? null);
      setError("");
    } catch (e) { if (!current.signal.aborted) setError((e as Error).message); }
    finally { if (!current.signal.aborted) setLoading(false); }
  }, [type, anime]);
  useEffect(() => {
    setSelectedId(null); setLoading(true);
    void refresh();
    const onFocus = () => { void refresh(); };
    const onVisibility = () => { if (document.visibilityState === "visible") void refresh(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => { controller.current?.abort(); window.removeEventListener("focus", onFocus); document.removeEventListener("visibilitychange", onVisibility); };
  }, [refresh]);
  const eligible = providers.filter(provider => !anime || provider.animeEnabled);
  const selected = selectProvider(eligible, type, selectedId);
  function select(id: string) {
    const provider = selectProvider(eligible, type, id);
    setSelectedId(provider?.id ?? null);
    if (provider) void fetch("/api/auth", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ [type === "movie" ? "providerMovie" : "providerTv"]: provider.id }) }).catch(() => {});
  }
  let url: string | null = null;
  let urlError = "";
  if (selected) try {
    url = resolveTemplate((type === "movie" ? selected.movieTemplate : selected.tvTemplate)!, type, { tmdbId, season, episode });
  } catch (e) { urlError = (e as Error).message; }
  return { providers: compatibleProviders(eligible, type), selected, select, url, error: error || urlError, loading, refresh, preferences };
}
