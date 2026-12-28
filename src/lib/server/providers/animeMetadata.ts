import "server-only";
import { getMovieDetails, getTvDetails, getTvSeasonDetails } from "../tmdbService";
import { createTmdbClient } from "../tmdbClient";
import type { AnimeIdentity } from "../../providers/anime";

type Season = { season_number: number; name?: string; air_date?: string; episode_count?: number };
type Episode = { episode_number: number; season_number?: number; air_date?: string };
type Title = {
  title?: string; original_title?: string; name?: string; original_name?: string;
  original_language?: string; genres?: { id: number }[]; release_date?: string; first_air_date?: string; seasons?: Season[];
};

export type AnimeMetadata = {
  titles: string[];
  date?: string;
  seriesDate?: string;
  episodes: Episode[];
  lastEpisode: number;
  seasonCount: number | null;
  absoluteStart: number | null;
};

export const isAnimeMetadata = (title: { original_language?: unknown; genres?: { id: number }[] }) =>
  title.original_language === "ja" && !!title.genres?.some(genre => genre.id === 16);

export function releaseDate(value?: string) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : undefined;
}

function absoluteEpisodeStart(seasons: Season[], season: number, date: string) {
  const earlier = seasons.filter(item => item.season_number > 0 && item.season_number < season).sort((a, b) => a.season_number - b.season_number);
  if (earlier.length !== season - 1 || !earlier.every((item, i) => {
    const followingDate = earlier[i + 1]?.air_date ?? date;
    return item.season_number === i + 1 && Number.isSafeInteger(item.episode_count) && item.episode_count! > 0 && !!releaseDate(item.air_date) && item.air_date! < followingDate;
  })) return null;
  return earlier.reduce((total, item) => total + item.episode_count!, 1);
}

async function alternateTitles(identity: AnimeIdentity): Promise<string[]> {
  const client = createTmdbClient();
  const path = `/${identity.type}/${identity.tmdbId}`;
  const [alternatives, translations] = await Promise.all([
    client.get(`${path}/alternative_titles`).then(result => result.data).catch(() => null),
    client.get(`${path}/translations`).then(result => result.data).catch(() => null),
  ]);
  const aliases = (alternatives?.results ?? alternatives?.titles ?? []) as { title?: string; iso_3166_1?: string }[];
  const translationsByLanguage = (translations?.translations ?? []) as { iso_639_1?: string; data?: { title?: string; name?: string } }[];
  return [
    ...translationsByLanguage.filter(row => row.iso_639_1 === "en" || row.iso_639_1 === "ja").map(row => row.data?.name || row.data?.title),
    ...aliases.filter(row => ["JP", "US", "GB"].includes(row.iso_3166_1 ?? "")).map(row => row.title),
  ].filter((title): title is string => typeof title === "string" && !!title.trim());
}

async function loadAliases(identity: AnimeIdentity) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([alternateTitles(identity), new Promise<string[]>(resolve => { timer = setTimeout(() => resolve([]), 2000); })]);
  } finally { clearTimeout(timer); }
}

export async function animeMetadata(identity: AnimeIdentity): Promise<AnimeMetadata> {
  const isMovie = identity.type === "movie";
  const [title, season]: [Title, { name?: string; air_date?: string; episodes?: Episode[] } | null] = await Promise.all([
    isMovie ? getMovieDetails(identity.tmdbId) : getTvDetails(identity.tmdbId),
    isMovie ? null : getTvSeasonDetails(identity.tmdbId, identity.season),
  ]).catch(() => { throw new Error("TMDB could not load the requested title or season metadata."); });
  if (!title || !isAnimeMetadata(title)) throw new Error("TMDB does not identify this title as Japanese animation.");

  const seasonTitle = season?.name?.trim();
  const baseTitles = [isMovie ? title.title : title.name, isMovie ? title.original_title : title.original_name, ...await loadAliases(identity)]
    .filter((value): value is string => typeof value === "string" && !!value.trim()).map(value => value.trim());
  const namedSeason = seasonTitle && !/^season\s*\d+$/i.test(seasonTitle) ? seasonTitle : undefined;
  const seasonAliases = namedSeason && identity.season > 1
    ? baseTitles.slice(0, 2).flatMap(base => [`${base} ${namedSeason}`, `${base} ${namedSeason.replace(/^the\s+/i, "")}`])
    : [];
  const titles = [...new Set([...seasonAliases, ...baseTitles, ...(namedSeason ? [namedSeason] : [])])].slice(0, 8);
  if (!titles.length) throw new Error("TMDB is missing the title of this release.");
  if (isMovie) {
    return { titles, date: title.release_date, episodes: [], lastEpisode: 0, seasonCount: 1, absoluteStart: 1 };
  }

  const seasons = title.seasons ?? [];
  const summary = seasons.find(item => item.season_number === identity.season);
  const episodes = (season?.episodes ?? []).filter(episode => Number.isSafeInteger(episode.episode_number) && episode.episode_number > 0 &&
    (episode.season_number === undefined || episode.season_number === identity.season)).sort((a, b) => a.episode_number - b.episode_number);
  // Older TMDB entries sometimes contain an empty or partial episode date.
  const seriesDate = [title.first_air_date, seasons.find(entry => entry.season_number === 1)?.air_date].find(value => !!releaseDate(value));
  const firstDate = [episodes.find(entry => entry.episode_number === 1)?.air_date, season?.air_date, summary?.air_date, identity.season === 1 ? seriesDate : undefined].find(value => !!releaseDate(value));
  const seasonCount = Number.isSafeInteger(summary?.episode_count) && summary!.episode_count! > 0 ? summary!.episode_count! : null;
  const lastEpisode = Math.max(seasonCount ?? 0, episodes.at(-1)?.episode_number ?? 0);
  if (!lastEpisode) throw new Error("TMDB has no episode list for this season.");
  return { titles, date: firstDate, seriesDate, episodes, lastEpisode, seasonCount, absoluteStart: firstDate && releaseDate(firstDate) ? absoluteEpisodeStart(seasons, identity.season, firstDate) : null };
}
