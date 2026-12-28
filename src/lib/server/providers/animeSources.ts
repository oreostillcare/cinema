import "server-only";
import type { AnimeEpisodeMapping, AnimeIdentity, AnimeSource, AnimeSourceResult, AnimeTitleMapping, AnimeVariant, AnimeViewerChoice } from "../../providers/anime";
import { resolveAnimeTemplate } from "../../providers/anime";
import type { Provider } from "../../providers/types";
import { hasDedicatedAnime, resolveTemplate } from "../../providers/templates";
import { providers, publicProvider } from "./service";
import { animeMappingsFor } from "./animeMappings";
import { confirmedAnimeMapping, type ConfirmedAnimeMapping } from "./animeAutoMapping";
import { isApprovedProvider, isCinemaHost } from "./allowlist";

const catalogName = (provider: Provider) => provider.animeIdType === "mal" ? "MyAnimeList" : "AniList";
const manualId = (provider: Provider, title?: AnimeTitleMapping) => provider.animeIdType === "anilist" ? title?.anilistId : provider.animeIdType === "mal" ? title?.malId : null;

function needsMetadata(provider: Provider, identity: AnimeIdentity, title?: AnimeTitleMapping, override?: AnimeEpisodeMapping) {
  if (!hasDedicatedAnime(provider) || (provider.animeIdType !== "anilist" && provider.animeIdType !== "mal")) return false;
  if (override) return override.available && !override.externalId && !manualId(provider, title);
  return !manualId(provider, title) || (provider.animeNumbering === "season" ? !title?.sourceSeason : identity.type === "tv" && !title?.absoluteStart);
}

function episodeUrl(url: string, identity: AnimeIdentity) {
  if (identity.type === "tv" && /\/(?:movie|movies|film|films)(?:\/|$)/i.test(new URL(url).pathname)) {
    throw new Error("This anime episode resolves to a movie route. Use the provider’s documented episode template.");
  }
  return url;
}

function sourceFor(provider: Provider, identity: AnimeIdentity, title?: AnimeTitleMapping, override?: AnimeEpisodeMapping, automatic?: ConfirmedAnimeMapping, lookupReason?: string): AnimeVariant[] {
  if (!hasDedicatedAnime(provider)) {
    const template = identity.type === "movie" ? provider.movieTemplate : provider.tvTemplate;
    if (!template) throw new Error(identity.type === "tv" ? "This provider needs an anime or TV episode template." : "This provider needs an anime film template.");
    return [{ audio: "original", url: episodeUrl(resolveTemplate(template, identity.type, identity), identity) }];
  }

  if (override && !override.available) throw new Error("This episode is marked unavailable for this provider");
  if (override && (override.idType !== provider.animeIdType || override.numbering !== provider.animeNumbering || !override.providerOrigin || new URL(override.providerOrigin).origin !== new URL(provider.baseUrl).origin)) throw new Error("The episode mapping uses an earlier provider origin, identifier or numbering setting");

  const conflict = automatic && ((title?.anilistId && title.anilistId !== automatic.anilistId) || (title?.malId && title.malId !== automatic.malId));
  const confirmed = conflict ? undefined : automatic;
  const confirmedId = provider.animeIdType === "anilist" ? confirmed?.anilistId : provider.animeIdType === "mal" ? confirmed?.malId : null;
  const explicitId = override?.externalId ?? manualId(provider, title);
  const mappedId = provider.animeIdType === "tmdb" ? identity.tmdbId : explicitId ?? confirmedId;
  const animeId = override?.externalId ?? (mappedId ? String(mappedId) : null);
  const mappingReason = conflict ? "The automatic match differs from the administrator’s title mapping." :
    provider.animeIdType === "mal" && confirmed && !confirmed.malId ? "The confirmed AniList entry has no MyAnimeList link." : lookupReason;
  if (!animeId) throw new Error(provider.animeIdType === "provider" ? "No official provider episode identifier is mapped." : `No ${catalogName(provider)} title mapping for this season. ${mappingReason ?? "Add a verified manual title mapping."}`);
  const canUseConfirmedNumbering = confirmedId && String(confirmedId) === animeId && confirmed;

  const offset = identity.type === "movie" ? 0 : identity.episode - 1;
  let season: number | null = null;
  let episode: number | null = null;
  if (override) {
    season = override.sourceSeason;
    episode = override.sourceEpisode;
  } else if (provider.animeNumbering === "absolute") {
    const start = title?.absoluteStart ?? (canUseConfirmedNumbering ? confirmed.absoluteStart : null);
    episode = identity.type === "movie" ? 1 : start ? start + offset : null;
  } else if (title?.sourceSeason && title.firstEpisode) {
    season = title.sourceSeason;
    episode = title.firstEpisode + offset;
  } else if (provider.animeIdType === "tmdb") {
    season = identity.type === "movie" ? 1 : identity.season;
    episode = identity.type === "movie" ? 1 : identity.episode;
  } else if (canUseConfirmedNumbering) {
    season = identity.type === "movie" ? 1 : identity.season;
    episode = confirmed.firstProviderEpisode + identity.episode - confirmed.firstTmdbEpisode;
  }
  if (!episode || (provider.animeNumbering === "season" && !season)) {
    throw new Error(`The provider needs a verified ${provider.animeNumbering === "absolute" ? "absolute episode offset" : "season and episode numbering"}. ${mappingReason ?? "Add a manual season mapping or episode override."}`);
  }
  const values = { animeId, season, episode };
  const subtitles = provider.animeSubtitleTemplate ? {
    en: resolveAnimeTemplate(provider.animeSubtitleTemplate, provider, { ...values, language: "en" }),
    fil: resolveAnimeTemplate(provider.animeSubtitleTemplate, provider, { ...values, language: "fil" }),
  } : {};
  const variants: AnimeVariant[] = [];
  if (provider.animeTemplate) variants.push({ audio: "sub", url: episodeUrl(resolveAnimeTemplate(provider.animeTemplate, provider, values), identity), subtitles });
  if (provider.animeDubTemplate) variants.push({ audio: "dub", url: episodeUrl(resolveAnimeTemplate(provider.animeDubTemplate, provider, values), identity), subtitles });
  return variants;
}

export async function animeSources(request: Request, identity: AnimeIdentity, choice?: AnimeViewerChoice): Promise<AnimeSourceResult> {
  const catalog = () => providers().list().filter(provider => hasDedicatedAnime(provider) || provider.animeEnabled);
  const initial = catalog();
  if (!initial.length) return { sources: [], emptyReason: identity.type === "tv" ? "No anime provider is configured for episodes. Add a dedicated anime source or enable anime for an authorized TV episode template." : "No anime provider is configured. Add a dedicated source for this anime film." };

  const { title, episodes } = animeMappingsFor(identity);
  const blocked = (provider: Provider) => provider.iframeRefusal ? "This provider has been marked incompatible with embedding." : !provider.enabled ? "This provider is disabled in Settings." :
    !isApprovedProvider(provider.baseUrl) ? "The provider’s origin is missing from Cinema’s server allowlist." :
      provider.playbackMode === "embed" && isCinemaHost(provider.baseUrl, request) ? "An embedded provider must use a different hostname from Cinema." : undefined;
  const automatic = initial.some(provider => !blocked(provider) && needsMetadata(provider, identity, title, episodes.get(provider.id)))
    ? await confirmedAnimeMapping(identity, choice) : undefined;
  // Keep edits made by the administrator while the metadata lookup was in flight.
  const current = automatic ? animeMappingsFor(identity) : { title, episodes };
  const sources = (automatic ? catalog() : initial).map((provider): AnimeSource => {
    const unavailable = (unavailableReason: string): AnimeSource => ({ provider: { id: provider.id, name: provider.name }, variants: [], unavailableReason });
    const reason = blocked(provider);
    if (reason) return unavailable(reason);
    try { return { provider: publicProvider(provider), variants: sourceFor(provider, identity, current.title, current.episodes.get(provider.id), automatic?.mapping, automatic?.reason) }; }
    catch (error) { return unavailable((error as Error).message); }
  });
  return { sources, review: automatic?.review };
}
