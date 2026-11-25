import { type Dispatch, type SetStateAction, useEffect, useState } from "react";
import { getTvAllEpisodes } from "../api/details";
import type { ErrorLike, TmdbEpisode, TmdbSeason } from "./useSeasonEpisodes";

type EpisodeResult = {
  id: number;
  season: number;
  episode: number;
  name?: string;
  overview?: string;
  air_date?: string | null;
  still?: string | null;
  runtime?: number | null;
};

type SeasonCache = Record<string, TmdbSeason | ErrorLike>;
const TMDB_STILL_BASE = "https://image.tmdb.org/t/p/w500";
const TMDB_STILL_BASE_RE = /^https?:\/\/image\.tmdb\.org\/t\/p\/(?:w\d+|original)/i;

export function useCrossSeasonEpisodeSearch({
  tmdbId, seasonNumber, seasonData, episodeFilter, setSeasonCache,
}: {
  tmdbId: number;
  seasonNumber: number;
  seasonData: TmdbSeason | ErrorLike | null;
  episodeFilter: string;
  setSeasonCache: Dispatch<SetStateAction<SeasonCache>>;
}) {
  const [allEpisodes, setAllEpisodes] = useState<EpisodeResult[] | null>(null);
  const [searchFailed, setSearchFailed] = useState(false);
  const query = episodeFilter.trim().toLowerCase();
  const isCrossSeason = query.length > 0;
  const searchingAll = isCrossSeason && !allEpisodes && !searchFailed;

  useEffect(() => {
    if (!searchingAll) return;
    let cancelled = false;

    getTvAllEpisodes(tmdbId)
      .then(data => {
        if (cancelled) return;
        const episodes = (Array.isArray(data?.episodes) ? data.episodes : []) as EpisodeResult[];
        setAllEpisodes(episodes);

        const seasons = new Map<number, TmdbEpisode[]>();
        for (const episode of episodes) {
          if (episode.season < 1) continue;
          const list = seasons.get(episode.season) ?? [];
          const stillPath = episode.still?.replace(TMDB_STILL_BASE_RE, "");
          list.push({
            id: episode.id,
            episode_number: episode.episode,
            name: episode.name,
            overview: episode.overview,
            air_date: episode.air_date ?? undefined,
            still_path: stillPath?.startsWith("/") ? stillPath : null,
            runtime: episode.runtime,
          });
          seasons.set(episode.season, list);
        }

        setSeasonCache(previous => {
          const next = { ...previous };
          for (const [number, episodes] of seasons) {
            const key = `${tmdbId}:${number}`;
            if (!next[key] || "__error" in next[key]) {
              next[key] = { episodes: episodes.slice().sort((a, b) => a.episode_number - b.episode_number) };
            }
          }
          return next;
        });
      })
      .catch(() => { if (!cancelled) setSearchFailed(true); });

    return () => { cancelled = true; };
  }, [searchingAll, setSeasonCache, tmdbId]);

  const seasonEpisodes = seasonData && !("__error" in seasonData) ? seasonData.episodes ?? [] : [];
  const episodes: EpisodeResult[] = isCrossSeason
    ? (allEpisodes ?? []).filter(item => {
        const season = `s${item.season}`;
        const episode = `e${item.episode}`;
        return (season + episode).includes(query) || (item.name ?? "").toLowerCase().includes(query);
      })
    : seasonEpisodes.map(item => ({
        id: item.id,
        season: seasonNumber,
        episode: item.episode_number,
        name: item.name,
        overview: item.overview,
        air_date: item.air_date,
        runtime: item.runtime,
        still: item.still_path ? TMDB_STILL_BASE + item.still_path : null,
      }));

  return { episodes, isCrossSeason, searchingAll, searchFailed, retrySearch: () => setSearchFailed(false) };
}
