import "server-only";
import Joi from "joi";
import { getDatabase } from "../db/connection";
import ServiceError from "../ServiceError";
import type { AnimeEpisodeMapping, AnimeEpisodeRange, AnimeIdentity, AnimeReleaseMapping, AnimeTitleMapping } from "../../providers/anime";
import { providers } from "./service";
import { hasDedicatedAnime } from "../../providers/templates";
import { confirmAnimeCandidate } from "./animeAutoMapping";

const positive = Joi.number().integer().positive().max(Number.MAX_SAFE_INTEGER);
const optionalNumber = positive.allow(null).default(null);
const identityFields = { type: Joi.string().valid("movie", "tv").required(), tmdbId: positive.required(), season: Joi.number().integer().min(0).max(Number.MAX_SAFE_INTEGER).required() };
const episodeFields = { ...identityFields, episode: Joi.number().integer().min(0).max(Number.MAX_SAFE_INTEGER).required() };
const releaseBounds = { firstTmdbEpisode: episodeFields.episode, lastTmdbEpisode: episodeFields.episode };
const titleSchema = Joi.object({ ...identityFields, anilistId: optionalNumber, malId: optionalNumber, sourceSeason: optionalNumber, firstEpisode: optionalNumber, absoluteStart: optionalNumber });
const episodeSchema = Joi.object({ ...episodeFields, providerId: Joi.string().max(80).required(), idType: Joi.string().valid("tmdb", "anilist", "mal", "provider").required(), numbering: Joi.string().valid("season", "absolute").required(), externalId: Joi.string().trim().max(160).empty("").allow(null).default(null), sourceSeason: optionalNumber, sourceEpisode: positive.required(), available: Joi.boolean().strict().default(true) });
const titleColumns = "media_type AS type,tmdb_id AS tmdbId,season,anilist_id AS anilistId,mal_id AS malId,source_season AS sourceSeason,first_episode AS firstEpisode,absolute_start AS absoluteStart";
const episodeColumns = "provider_id AS providerId,provider_origin AS providerOrigin,media_type AS type,tmdb_id AS tmdbId,season,episode,id_type AS idType,numbering,external_id AS externalId,source_season AS sourceSeason,source_episode AS sourceEpisode,available";

function validate<T>(schema: Joi.Schema, raw: unknown): T {
  const { value, error } = schema.validate(raw, { allowUnknown: false, convert: true });
  if (error) throw ServiceError.validationFailed(error.details[0].message);
  return value as T;
}

function checkIdentity(identity: Omit<AnimeIdentity, "episode"> & { episode?: number }) {
  if (identity.type === "movie" ? identity.season !== 0 || (identity.episode !== undefined && identity.episode !== 0) : identity.season < 1 || (identity.episode !== undefined && identity.episode < 1)) {
    throw ServiceError.validationFailed("Movie mappings use season and episode 0. TV mappings require positive season and episode numbers.");
  }
}

export function validateAnimeIdentity(raw: unknown) {
  const identity = validate<AnimeIdentity>(Joi.object(episodeFields), raw);
  checkIdentity(identity);
  return identity;
}

export function listAnimeMappings() {
  const db = getDatabase();
  return {
    titles: db.prepare(`SELECT ${titleColumns} FROM anime_title_mappings ORDER BY media_type,tmdb_id,season`).all() as unknown as AnimeTitleMapping[],
    episodes: (db.prepare(`SELECT ${episodeColumns} FROM anime_episode_sources ORDER BY tmdb_id,season,episode,provider_id`).all() as unknown as AnimeEpisodeMapping[]).map(mapping => ({ ...mapping, available: !!mapping.available })),
    releases: db.prepare(`SELECT media_type AS type,tmdb_id AS tmdbId,season,first_tmdb_episode AS firstTmdbEpisode,last_tmdb_episode AS lastTmdbEpisode,
      first_provider_episode AS firstProviderEpisode,anilist_id AS anilistId,mal_id AS malId FROM anime_confirmed_mappings
      WHERE confirmed_by_admin=1 ORDER BY tmdb_id,season,first_tmdb_episode`).all() as unknown as AnimeReleaseMapping[],
  };
}

export function animeMappingsFor(identity: AnimeIdentity) {
  const db = getDatabase();
  const title = db.prepare(`SELECT ${titleColumns} FROM anime_title_mappings WHERE media_type=? AND tmdb_id=? AND season=?`).get(identity.type, identity.tmdbId, identity.season) as AnimeTitleMapping | undefined;
  const episodes = db.prepare(`SELECT ${episodeColumns} FROM anime_episode_sources WHERE media_type=? AND tmdb_id=? AND season=? AND episode=?`).all(identity.type, identity.tmdbId, identity.season, identity.episode) as unknown as AnimeEpisodeMapping[];
  return { title, episodes: new Map(episodes.map(mapping => [mapping.providerId, { ...mapping, available: !!mapping.available }])) };
}

export function saveAnimeTitleMapping(raw: unknown) {
  const mapping = validate<AnimeTitleMapping>(titleSchema, raw);
  checkIdentity(mapping);
  if ((mapping.sourceSeason === null) !== (mapping.firstEpisode === null)) throw ServiceError.validationFailed("Supply both the mapped source season and first episode, or leave both blank");
  getDatabase().prepare(`INSERT INTO anime_title_mappings VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(media_type,tmdb_id,season) DO UPDATE SET
    anilist_id=excluded.anilist_id,mal_id=excluded.mal_id,source_season=excluded.source_season,first_episode=excluded.first_episode,absolute_start=excluded.absolute_start`)
    .run(mapping.type,mapping.tmdbId,mapping.season,mapping.anilistId,mapping.malId,mapping.sourceSeason,mapping.firstEpisode,mapping.absoluteStart);
  return listAnimeMappings();
}

export function saveAnimeEpisodeMapping(raw: unknown) {
  const mapping = validate<AnimeEpisodeMapping>(episodeSchema, raw);
  checkIdentity(mapping);
  const provider = providers().get(mapping.providerId);
  if (!hasDedicatedAnime(provider) || provider.animeIdType !== mapping.idType || provider.animeNumbering !== mapping.numbering) throw ServiceError.validationFailed("Select the dedicated provider's current identifier and numbering settings");
  if (mapping.idType === "provider" && (!mapping.externalId || !/^[A-Za-z0-9_-]{1,160}$/.test(mapping.externalId))) throw ServiceError.validationFailed("Provider-specific mappings require a safe external episode identifier");
  if (mapping.externalId && mapping.idType !== "provider" && (!/^[1-9]\d*$/.test(mapping.externalId) || !Number.isSafeInteger(Number(mapping.externalId)))) throw ServiceError.validationFailed("TMDB, AniList and MyAnimeList identifiers must be positive numeric IDs");
  if (mapping.numbering === "season" && !mapping.sourceSeason) throw ServiceError.validationFailed("Season-based mappings require a provider season");
  getDatabase().prepare(`INSERT INTO anime_episode_sources (provider_id,media_type,tmdb_id,season,episode,id_type,numbering,external_id,source_season,source_episode,available,provider_origin)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(provider_id,media_type,tmdb_id,season,episode) DO UPDATE SET
    id_type=excluded.id_type,numbering=excluded.numbering,external_id=excluded.external_id,source_season=excluded.source_season,source_episode=excluded.source_episode,available=excluded.available,provider_origin=excluded.provider_origin`)
    .run(mapping.providerId,mapping.type,mapping.tmdbId,mapping.season,mapping.episode,mapping.idType,mapping.numbering,mapping.externalId,mapping.sourceSeason,mapping.sourceEpisode,Number(mapping.available),new URL(provider.baseUrl).origin);
  return listAnimeMappings();
}

export async function saveAnimeReleaseMapping(raw: unknown) {
  const { anilistId, firstTmdbEpisode, lastTmdbEpisode, firstProviderEpisode, absoluteStart, ...identity } = validate<AnimeIdentity & AnimeEpisodeRange & { anilistId: number; absoluteStart: number | null }>(
    Joi.object({ ...episodeFields, ...releaseBounds, anilistId: positive.required(), firstProviderEpisode: positive.required(), absoluteStart: optionalNumber }), raw);
  checkIdentity(identity);
  await confirmAnimeCandidate(identity, anilistId, { firstTmdbEpisode, lastTmdbEpisode, firstProviderEpisode }, absoluteStart);
  return listAnimeMappings();
}

export function deleteAnimeMapping(kind: "title" | "episode" | "release", raw: unknown) {
  const db = getDatabase();
  if (kind === "title") {
    const identity = validate<Omit<AnimeIdentity, "episode">>(Joi.object(identityFields), raw);
    checkIdentity(identity);
    db.prepare("DELETE FROM anime_title_mappings WHERE media_type=? AND tmdb_id=? AND season=?").run(identity.type,identity.tmdbId,identity.season);
  } else if (kind === "release") {
    const mapping = validate<Omit<AnimeReleaseMapping, "anilistId" | "malId" | "firstProviderEpisode">>(Joi.object({ ...identityFields, ...releaseBounds }), raw);
    checkIdentity(mapping);
    db.prepare("DELETE FROM anime_confirmed_mappings WHERE media_type=? AND tmdb_id=? AND season=? AND first_tmdb_episode=? AND last_tmdb_episode=? AND confirmed_by_admin=1")
      .run(mapping.type, mapping.tmdbId, mapping.season, mapping.firstTmdbEpisode, mapping.lastTmdbEpisode);
  } else {
    const identity = validate<AnimeIdentity & { providerId: string }>(Joi.object({ ...episodeFields, providerId: Joi.string().max(80).required() }), raw);
    checkIdentity(identity);
    db.prepare("DELETE FROM anime_episode_sources WHERE provider_id=? AND media_type=? AND tmdb_id=? AND season=? AND episode=?").run(identity.providerId,identity.type,identity.tmdbId,identity.season,identity.episode);
  }
  return listAnimeMappings();
}
