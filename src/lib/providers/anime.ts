import type { AnimeAudio, AnimeIdType, AnimeNumbering, MediaType, Provider } from "./types";
import { providerUrl } from "./templates";

export type AnimeIdentity = { type: MediaType; tmdbId: number; season: number; episode: number };
export type AnimeTitleMapping = Omit<AnimeIdentity, "episode"> & {
  anilistId: number | null;
  malId: number | null;
  sourceSeason: number | null;
  firstEpisode: number | null;
  absoluteStart: number | null;
};
export type AnimeEpisodeMapping = AnimeIdentity & {
  providerId: string;
  providerOrigin?: string;
  idType: AnimeIdType;
  numbering: AnimeNumbering;
  externalId: string | null;
  sourceSeason: number | null;
  sourceEpisode: number;
  available: boolean;
};
export type AnimeVariant = { audio: AnimeAudio; url: string; subtitles?: Partial<Record<"en" | "fil", string>> };
export type AnimeSource = { provider: Provider; variants: AnimeVariant[]; unavailableReason?: never } |
  { provider: Pick<Provider, "id" | "name">; variants: []; unavailableReason: string };
export type AnimeEpisodeRange = { firstTmdbEpisode: number; lastTmdbEpisode: number; firstProviderEpisode: number };
export type AnimeReleaseMapping = Omit<AnimeIdentity, "episode"> & AnimeEpisodeRange & { anilistId: number; malId: number | null };
export type AnimeViewerChoice = { anilistId: number; providerEpisode?: number };
export type AnimeMatchCandidate = {
  anilistId: number;
  malId: number | null;
  title: string;
  alternateTitles: string[];
  format: string;
  premiere: string | null;
  episodeCount: number | null;
  evidence: string[];
  range: AnimeEpisodeRange | null;
  selectable?: boolean;
};
export type AnimeMatchReview = { reason: string; candidates: AnimeMatchCandidate[]; tmdbLastEpisode: number; absoluteStart: number | null; tmdbTitle?: string; tmdbPremiere?: string; tmdbSeriesPremiere?: string };
export type AnimeSourceResult = { sources: AnimeSource[]; emptyReason?: string; review?: AnimeMatchReview };

export const animeDefaults = {
  animeIdType: "tmdb" as const,
  animeNumbering: "season" as const,
  animeTemplate: null,
  animeDubTemplate: null,
  animeSubtitleTemplate: null,
};

export function validateAnimeTemplate(template: string, idType: AnimeIdType, numbering: AnimeNumbering, baseUrl: string, subtitles = false) {
  const tokens = [...template.matchAll(/\{([^{}]+)\}/g)].map(match => match[1]);
  const required = ["animeId", ...(idType === "provider" ? [] : ["episode"]), ...(idType === "tmdb" && numbering === "season" ? ["season"] : []), ...(subtitles ? ["language"] : [])];
  const allowed = ["animeId", "episode", ...(numbering === "season" ? ["season"] : []), ...(subtitles ? ["language"] : [])];
  if (tokens.some(token => !allowed.includes(token))) throw new Error("Unsupported anime template placeholder");
  if (required.some(token => !tokens.includes(token))) throw new Error(`Anime template requires ${required.map(token => `{${token}}`).join(", ")}`);
  const sample = template.replace(/\{[^{}]+\}/g, "1");
  const authority = template.match(/^https:\/\/([^/?)]+)/)?.[1];
  if (/[{}]/.test(sample) || !authority || /[{}]/.test(authority)) throw new Error("Placeholders belong in the path or query");
  if (providerUrl(sample).origin !== providerUrl(baseUrl).origin) throw new Error("Anime template must use the same origin as the base URL");
}

export function resolveAnimeTemplate(template: string, provider: Pick<Provider, "animeIdType" | "animeNumbering" | "baseUrl">, values: { animeId: string; season: number | null; episode: number; language?: string }) {
  validateAnimeTemplate(template, provider.animeIdType, provider.animeNumbering, provider.baseUrl, values.language !== undefined);
  if (provider.animeIdType === "provider" ? !/^[A-Za-z0-9_-]{1,160}$/.test(values.animeId) : !/^[1-9]\d*$/.test(values.animeId) || !Number.isSafeInteger(Number(values.animeId))) throw new Error("Invalid external anime identifier");
  const url = template.replace(/\{(animeId|season|episode|language)\}/g, (_, key: keyof typeof values) => {
    const value = values[key];
    if (key === "season" || key === "episode") {
      if (!Number.isSafeInteger(value) || Number(value) <= 0) throw new Error(`Missing mapped ${key} number`);
    } else if (!value) throw new Error(`Missing mapped ${key}`);
    return encodeURIComponent(String(value));
  });
  const resolved = providerUrl(url);
  if (resolved.origin !== providerUrl(provider.baseUrl).origin) throw new Error("Anime source origin changed");
  return resolved.toString();
}
