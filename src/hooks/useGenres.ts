import { useEffect, useState } from "react";
import { getGenresTmdb, type Genre, type MediaType } from "../api/tmdb";

const genreCache = new Map<MediaType, Genre[]>();

export function useGenres(type?: MediaType) {
  const [result, setResult] = useState<{ type: MediaType; genres?: Genre[]; failed: boolean }>();
  const [attempt, setAttempt] = useState(0);
  const cached = type ? genreCache.get(type) : undefined;
  const genres = result?.type === type ? result?.genres : cached;
  const failed = result?.type === type && result?.failed === true && !genres;

  useEffect(() => {
    if (!type) return;
    const controller = new AbortController();
    getGenresTmdb(type, controller.signal)
      .then(({ genres }) => {
        if (controller.signal.aborted) return;
        genreCache.set(type, genres);
        setResult({ type, genres, failed: false });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ type, genres: genreCache.get(type), failed: true });
      });
    return () => controller.abort();
  }, [attempt, type]);

  function retry() {
    setResult(undefined);
    setAttempt(value => value + 1);
  }

  return { genres, failed, retry };
}
