import "server-only";
import { getDatabase } from "../db/connection";
import { transaction } from "../db/transactions";
import ServiceError from "../ServiceError";
import type { AnimeEpisodeRange, AnimeIdentity, AnimeMatchReview, AnimeViewerChoice } from "../../providers/anime";
import { animeMetadata, type AnimeMetadata } from "./animeMetadata";
import { automaticCandidate, coversEpisode, rankCandidates, type AniListMedia } from "./animeRanking";
import { WindowLimiter } from "./rateLimit";

export type ConfirmedAnimeMapping = AnimeEpisodeRange & { anilistId: number; malId: number | null; absoluteStart: number | null };
type Result = { mapping?: ConfirmedAnimeMapping; reason?: string; review?: AnimeMatchReview };
type Lookup = { metadata: AnimeMetadata; ranked: ReturnType<typeof rankCandidates> };
const pending = new Map<string, Promise<Lookup>>();
const recent = new Map<string, { lookup?: Lookup; reason?: string; expires: number }>();
const lookupLimit = new WindowLimiter(20);
const day = 86_400_000;
let rateLimitedUntil = 0;

async function fetchCandidates(titles: string[]): Promise<AniListMedia[]> {
  if (Date.now() < rateLimitedUntil || !lookupLimit.take()) throw new Error("AniList metadata lookup is temporarily busy. Try again shortly.");
  const fields = titles.map((_, i) => `result${i}: Page(page: 1, perPage: 16) { media(type: ANIME, search: $title${i}, isAdult: false) { id idMal format title { english romaji native } synonyms startDate { year month day } episodes status nextAiringEpisode { episode } } }`);
  const query = `query ConfirmAnime(${titles.map((_, i) => `$title${i}: String!`).join(", ")}) { ${fields.join(" ")} }`;
  const response = await fetch("https://graphql.anilist.co", {
    method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables: Object.fromEntries(titles.map((title, i) => [`title${i}`, title.slice(0, 160)])) }),
    cache: "no-store", signal: AbortSignal.timeout(5000), redirect: "error",
  }).catch(() => null);
  if (response?.status === 429) {
    rateLimitedUntil = Date.now() + Math.min(15 * 60, Math.max(30, Number(response.headers.get("Retry-After")) || 60)) * 1000;
    throw new Error("AniList rate-limited metadata lookups. Try again shortly.");
  }
  if (!response?.ok) throw new Error("AniList metadata is temporarily unavailable.");
  const payload = await response.json().catch(() => null) as { data?: Record<string, { media?: AniListMedia[] }>; errors?: unknown[] } | null;
  if (!payload?.data || payload.errors?.length || !fields.every((_, i) => Array.isArray(payload.data?.[`result${i}`]?.media))) throw new Error("AniList returned an incomplete metadata response.");
  const media = Object.values(payload.data).flatMap(page => page.media ?? []).filter(entry => entry && Number.isSafeInteger(entry.id) && entry.id > 0);
  return [...new Map(media.map(entry => [entry.id, entry])).values()];
}

function lookup(identity: AnimeIdentity): Promise<Lookup> {
  const key = `${identity.type}:${identity.tmdbId}:${identity.season}`;
  const saved = recent.get(key);
  if (saved && saved.expires > Date.now()) return saved.lookup ? Promise.resolve(saved.lookup) : Promise.reject(new Error(saved.reason));
  const existing = pending.get(key);
  if (existing) return existing;
  if (pending.size >= 4) return Promise.reject(new Error("Anime metadata lookup is busy. Try again shortly."));
  const store = (value: { lookup?: Lookup; reason?: string }, ttl: number) => {
    if (recent.size >= 128) recent.delete(recent.keys().next().value!);
    recent.set(key, { ...value, expires: Date.now() + ttl });
  };
  const work = animeMetadata(identity).then(async metadata => {
    const titles = identity.season > 1 ? [...new Set([`${metadata.titles[0]} Season ${identity.season}`, ...metadata.titles])] : metadata.titles;
    const ranked = rankCandidates(await fetchCandidates(titles), identity, metadata);
    const result = { metadata, ranked };
    store({ lookup: result }, 120_000);
    return result;
  }).catch((error: unknown) => {
    const reason = error instanceof Error ? error.message : "The metadata match could not be confirmed.";
    store({ reason }, 30_000);
    throw new Error(reason);
  }).finally(() => pending.delete(key));
  pending.set(key, work);
  return work;
}

function savedMapping(identity: AnimeIdentity) {
  return getDatabase().prepare(`SELECT anilist_id AS anilistId,mal_id AS malId,first_tmdb_episode AS firstTmdbEpisode,
    last_tmdb_episode AS lastTmdbEpisode,first_provider_episode AS firstProviderEpisode,absolute_start AS absoluteStart
    FROM anime_confirmed_mappings WHERE media_type=? AND tmdb_id=? AND season=? AND ? BETWEEN first_tmdb_episode AND last_tmdb_episode
    AND (confirmed_by_admin=1 OR expires_at>?) ORDER BY confirmed_by_admin DESC,expires_at DESC LIMIT 1`)
    .get(identity.type, identity.tmdbId, identity.season, identity.episode, Date.now()) as ConfirmedAnimeMapping | undefined;
}

function saveMapping(identity: AnimeIdentity, mapping: ConfirmedAnimeMapping, expires: number | null) {
  const db = getDatabase();
  return transaction(db, () => {
    db.prepare("DELETE FROM anime_confirmed_mappings WHERE expires_at<=?").run(Date.now());
    if (expires === null) {
      const manual = db.prepare("SELECT anilist_id,mal_id FROM anime_title_mappings WHERE media_type=? AND tmdb_id=? AND season=?")
        .get(identity.type, identity.tmdbId, identity.season);
      if ((manual?.anilist_id && manual.anilist_id !== mapping.anilistId) || (manual?.mal_id && manual.mal_id !== mapping.malId)) {
        throw ServiceError.conflict("An existing manual title mapping points to another entry. Edit the manual mapping in Manage Sources.");
      }
      const overlap = db.prepare(`SELECT 1 FROM anime_confirmed_mappings WHERE media_type=? AND tmdb_id=? AND season=? AND confirmed_by_admin=1
        AND first_tmdb_episode<=? AND last_tmdb_episode>=? AND (first_tmdb_episode!=? OR last_tmdb_episode!=?)`)
        .get(identity.type, identity.tmdbId, identity.season, mapping.lastTmdbEpisode, mapping.firstTmdbEpisode, mapping.firstTmdbEpisode, mapping.lastTmdbEpisode);
      if (overlap) throw ServiceError.conflict("This episode range overlaps an already confirmed release. Remove that mapping in Manage Sources before replacing it.");
      db.prepare(`DELETE FROM anime_confirmed_mappings WHERE media_type=? AND tmdb_id=? AND season=? AND confirmed_by_admin=0
        AND first_tmdb_episode<=? AND last_tmdb_episode>=?`).run(identity.type, identity.tmdbId, identity.season, mapping.lastTmdbEpisode, mapping.firstTmdbEpisode);
    }
    db.prepare(`INSERT INTO anime_confirmed_mappings VALUES(?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(media_type,tmdb_id,season,first_tmdb_episode,last_tmdb_episode) DO UPDATE SET
      anilist_id=excluded.anilist_id,mal_id=excluded.mal_id,first_provider_episode=excluded.first_provider_episode,
      absolute_start=excluded.absolute_start,confirmed_by_admin=excluded.confirmed_by_admin,expires_at=excluded.expires_at
      WHERE anime_confirmed_mappings.confirmed_by_admin=0 OR excluded.confirmed_by_admin=1`)
      .run(identity.type, identity.tmdbId, identity.season, mapping.anilistId, mapping.malId, mapping.firstTmdbEpisode, mapping.lastTmdbEpisode,
        mapping.firstProviderEpisode, mapping.absoluteStart, Number(expires === null), expires);
    return savedMapping(identity);
  }, "IMMEDIATE");
}

export async function confirmedAnimeMapping(identity: AnimeIdentity, choice?: AnimeViewerChoice): Promise<Result> {
  const cached = savedMapping(identity);
  if (cached) return { mapping: cached };
  try {
    const { metadata, ranked } = await lookup(identity);
    if (identity.episode > metadata.lastEpisode) return { reason: `TMDB episode ${identity.episode} is outside the ${metadata.lastEpisode} episodes known for this season.` };
    const match = automaticCandidate(ranked, identity.episode);
    if (match?.range) {
      const { anilistId, malId, range } = match;
      const mapping = saveMapping(identity, { ...range, anilistId, malId, absoluteStart: metadata.absoluteStart }, Date.now() + (match.cacheForDay || !malId ? 1 : 30) * day);
      if (mapping) return { mapping };
    }
    // Viewer choices are validated against the metadata search and are transient.
    // They never write to the shared mapping database or override an admin mapping.
    if (choice) {
      const chosen = ranked.find(candidate => candidate.anilistId === choice.anilistId && candidate.selectable);
      if (chosen?.range && coversEpisode(chosen.range, identity.episode)) {
        return { mapping: { ...chosen.range, anilistId: chosen.anilistId, malId: chosen.malId, absoluteStart: metadata.absoluteStart } };
      }
      const selectedEpisode = choice.providerEpisode;
      if (chosen && !chosen.range && identity.type === "tv" && selectedEpisode && Number.isSafeInteger(selectedEpisode) && selectedEpisode > 0 &&
          (!chosen.episodeCount || selectedEpisode <= chosen.episodeCount)) {
        return { mapping: { firstTmdbEpisode: identity.episode, lastTmdbEpisode: identity.episode, firstProviderEpisode: selectedEpisode, anilistId: chosen.anilistId, malId: chosen.malId, absoluteStart: metadata.absoluteStart } };
      }
    }
    const reason = ranked.filter(candidate => candidate.anchored && candidate.canAutoMap && coversEpisode(candidate.range, identity.episode)).length > 1
      ? "Multiple AniList entries match this release. Choose a matching release to try on this device."
      : ranked.length ? "The correct release or episode range is uncertain. Choose a matching release to try on this device."
      : "AniList returned no sufficiently related titles. The release may be missing from the catalog.";
    const candidates = [...ranked].sort((a, b) => Number(coversEpisode(b.range, identity.episode)) - Number(coversEpisode(a.range, identity.episode)) || b.score - a.score)
      .slice(0, 6).map(({ anilistId, malId, title, alternateTitles, format, premiere, episodeCount, evidence, range, selectable }) =>
        ({ anilistId, malId, title, alternateTitles, format, premiere, episodeCount, evidence, range, selectable }));
    return { reason, review: candidates.length ? { reason, candidates, tmdbLastEpisode: metadata.lastEpisode, absoluteStart: metadata.absoluteStart, tmdbTitle: metadata.titles[0], tmdbPremiere: metadata.date, tmdbSeriesPremiere: metadata.seriesDate } : undefined };
  } catch (error) {
    return { reason: error instanceof Error ? error.message : "The metadata match could not be confirmed." };
  }
}

export async function confirmAnimeCandidate(identity: AnimeIdentity, anilistId: number, range: AnimeEpisodeRange, absoluteStart: number | null) {
  let result: Lookup;
  try { result = await lookup(identity); }
  catch (error) { throw ServiceError.conflict((error as Error).message); }
  const { metadata, ranked } = result;
  const candidate = ranked.find(entry => entry.anilistId === anilistId);
  if (!candidate) throw ServiceError.validationFailed("Select a candidate returned for this TMDB title and season.");
  if (!coversEpisode(range, identity.episode) || range.lastTmdbEpisode > metadata.lastEpisode || (identity.type === "tv" ? range.firstTmdbEpisode < 1 : range.firstTmdbEpisode !== 0 || range.firstProviderEpisode !== 1)) {
    throw ServiceError.validationFailed("The confirmed range must include the current episode and stay within this TMDB release.");
  }
  const providerLast = range.firstProviderEpisode + (range.lastTmdbEpisode - range.firstTmdbEpisode);
  if (!Number.isSafeInteger(providerLast) || (identity.type === "tv" && candidate.episodeCount && providerLast > candidate.episodeCount)) {
    throw ServiceError.validationFailed("The confirmed range exceeds this AniList entry’s episode count.");
  }
  if (absoluteStart && (!Number.isSafeInteger(absoluteStart + range.lastTmdbEpisode - 1) || identity.type === "movie")) throw ServiceError.validationFailed("Provide a valid absolute start number for a TV season.");
  return saveMapping(identity, { ...range, anilistId, malId: candidate.malId, absoluteStart: absoluteStart ?? metadata.absoluteStart }, null);
}
