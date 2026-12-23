import { routeHandler } from "@/lib/server/routeHandler";
import ServiceError from "@/lib/server/ServiceError";

type Anime = { id: number; title: { english: string | null; romaji: string }; coverImage: { large: string }; nextAiringEpisode: { episode: number; airingAt: number } | null; averageScore: number | null; episodes: number | null; siteUrl: string };
let cached: { until: number; results: Anime[] } | undefined;
let pending: Promise<Anime[]> | undefined;
let retryAfter = 0;

async function loadAiring() {
  if (cached && cached.until > Date.now()) return cached.results;
  if (Date.now() < retryAfter) throw ServiceError.internalServerError("AniList is temporarily unavailable.");
  if (!pending) pending = (async () => {
    const response = await fetch("https://graphql.anilist.co", {
      method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query: `query { Page(page: 1, perPage: 12) { media(type: ANIME, status: RELEASING, isAdult: false, sort: POPULARITY_DESC) { id title { english romaji } coverImage { large } nextAiringEpisode { episode airingAt } averageScore episodes siteUrl } } }` }),
      signal: AbortSignal.timeout(10000), cache: "no-store",
    });
    if (!response.ok) {
      retryAfter = Date.now() + Math.max(60000, (Number(response.headers.get("retry-after")) || 0) * 1000);
      throw ServiceError.internalServerError("AniList unavailable.");
    }
    const data = await response.json();
    if (!Array.isArray(data.data?.Page?.media)) throw ServiceError.internalServerError("AniList unavailable.");
    const results = data.data.Page.media as Anime[];
    cached = { until: Date.now() + 5 * 60000, results };
    return results;
  })().finally(() => { pending = undefined; });
  return pending;
}

export const GET = routeHandler({}, async () => ({ results: await loadAiring() }));
