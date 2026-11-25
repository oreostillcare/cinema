import { useCallback, useEffect, useRef, useState } from "react";
import {
  discoverByGenreTmdb, popularTmdb, topRatedTmdb, trendingTmdb,
  type CatalogPageResponse, type MediaType, type SearchResult, type TopRatedResponse,
} from "../api/tmdb";
import type { CatalogList } from "../lib/catalogLists";

type CatalogFeed = {
  items: SearchResult[];
  nextPage: number | null | undefined;
  imdbCount: number;
  autoLoad: boolean;
};

const emptyFeed: CatalogFeed = { items: [], nextPage: undefined, imdbCount: 0, autoLoad: true };
const cachedFeeds = new Map<string, CatalogFeed>();

type CatalogLoader = (type: MediaType, page: number | undefined, signal: AbortSignal, genreId: number) =>
  Promise<CatalogPageResponse & { rankingSource?: TopRatedResponse["rankingSource"] }>;

const loadPage: Record<CatalogList, CatalogLoader> = {
  trending: (type, page, signal) => trendingTmdb(type, "day", page, signal),
  popular: popularTmdb,
  "top-rated": topRatedTmdb,
  genre: (type, page, signal, genreId) => discoverByGenreTmdb(type, genreId, page, signal),
};

export function useCatalogFeed(list: CatalogList, type: MediaType, genreId = 0) {
  const key = `${list}:${type}:${genreId}`;
  const [feed, setFeed] = useState(() => cachedFeeds.get(key) ?? emptyFeed);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const latestFeed = useRef(feed);
  const pending = useRef<AbortController | null>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const loadMore = useCallback(async () => {
    const current = latestFeed.current;
    if (pending.current || current.nextPage === null) return;

    const controller = new AbortController();
    pending.current = controller;
    setFailed(false);
    setLoading(true);

    try {
      const page = await loadPage[list](type, current.nextPage, controller.signal, genreId);
      if (controller.signal.aborted) return;

      const seen = new Set(current.items.map(item => `${item.type}:${item.id}`));
      const additions = page.results.filter(item => {
        const key = `${item.type}:${item.id}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      const next = {
        items: [...current.items, ...additions],
        nextPage: page.nextPage,
        imdbCount: page.rankingSource === "imdb" ? additions.length : current.imdbCount,
        autoLoad: additions.length > 0,
      };
      cachedFeeds.set(key, next);
      latestFeed.current = next;
      setFeed(next);
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setLoading(false);
      }
    }
  }, [genreId, key, list, type]);

  useEffect(() => () => {
    pending.current?.abort();
    pending.current = null;
  }, []);

  useEffect(() => {
    if (feed.nextPage === undefined && !failed) void loadMore();
  }, [failed, feed.nextPage, loadMore]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !feed.autoLoad || feed.nextPage == null || loading || failed || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) void loadMore();
    }, { rootMargin: "0px 0px 600px 0px" });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [failed, feed, loading, loadMore]);

  return { ...feed, failed, loading, loadMore, sentinelRef };
}
