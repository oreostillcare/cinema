import { routeHandler } from "@/lib/server/routeHandler";
import { discoverCatalog, getPopular, getRecommendations, getTopRated, getTrending } from "@/lib/server/tmdbService";
import { listLibrary } from "@/lib/server/library";

export const GET = routeHandler({}, async (_, __, user) => {
  const seed = listLibrary(user.id, "history", 1).results[0] ?? listLibrary(user.id, "watchlist", 1).results[0];
  const tasks = {
    featured: getTrending("all", "day"), trendingMovies: getTrending("movie", "day"), popularMovies: getPopular("movie"),
    trendingSeries: getTrending("tv", "day"), recent: discoverCatalog("recent", "movie", {}),
    anime: discoverCatalog("anime", "tv", {}), airing: discoverCatalog("airing", "tv", {}),
    korean: discoverCatalog("kdrama", "tv", {}), asian: discoverCatalog("asian", "tv", {}),
    topRated: getTopRated("movie"), recommended: seed ? getRecommendations(seed.id, seed.type) : Promise.resolve({ results: [] }),
  };
  const entries = Object.entries(tasks);
  const settled = await Promise.allSettled(entries.map(([, promise]) => promise));
  return { collections: Object.fromEntries(entries.map(([key], index) => {
    const result = settled[index];
    return [key, result.status === "fulfilled" ? result.value.results : []];
  })), unavailable: settled.slice(0, -1).every(result => result.status === "rejected") };
});
