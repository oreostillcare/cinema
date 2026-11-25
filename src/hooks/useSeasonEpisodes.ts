import { useEffect, useState } from "react";
import { getTvSeason } from "../api/details";

export type TmdbEpisode = {
  id: number;
  name?: string;
  overview?: string;
  still_path?: string | null;
  episode_number: number;
  air_date?: string;
  runtime?: number | null;
};

export type TmdbSeason = { episodes?: TmdbEpisode[] };
export type ErrorLike = { __error: true };

export function useSeasonEpisodes(tmdbId: number, seasonNumber: number) {
  const [seasonCache, setSeasonCache] = useState<Record<string, TmdbSeason | ErrorLike>>({});
  const cacheKey = `${tmdbId}:${seasonNumber}`;
  const seasonData = seasonCache[cacheKey] ?? null;

  useEffect(() => {
    if (seasonData) return;
    let cancelled = false;

    const store = (season: TmdbSeason | ErrorLike) => {
      if (!cancelled) {
        setSeasonCache(previous => previous[cacheKey] ? previous : { ...previous, [cacheKey]: season });
      }
    };

    getTvSeason(tmdbId, seasonNumber)
      .then(store)
      .catch(() => store({ __error: true }));

    return () => { cancelled = true; };
  }, [cacheKey, seasonData, seasonNumber, tmdbId]);

  function retrySeason() {
    setSeasonCache(previous => {
      const next = { ...previous };
      delete next[cacheKey];
      return next;
    });
  }

  return { seasonData, loadingSeason: !seasonData, setSeasonCache, retrySeason };
}
