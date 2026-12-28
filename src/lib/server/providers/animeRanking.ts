import type { AnimeEpisodeRange, AnimeIdentity, AnimeMatchCandidate } from "../../providers/anime";
import { releaseDate, type AnimeMetadata } from "./animeMetadata";

export type AniListMedia = {
  id: number;
  idMal: number | null;
  format: string;
  title: { english?: string; romaji?: string; native?: string };
  synonyms: string[] | null;
  startDate: { year?: number; month?: number; day?: number };
  episodes: number | null;
  status?: string;
  nextAiringEpisode?: { episode?: number } | null;
};

type Ranked = AnimeMatchCandidate & { score: number; anchored: boolean; canAutoMap: boolean; cacheForDay: boolean; anchorKind?: string; namedPart: boolean };
const day = 86_400_000;
const positive = (value?: number | null): value is number => Number.isSafeInteger(value) && value! > 0;
const titleKey = (title: string) => title.normalize("NFKD").replace(/([a-z])\p{M}+/giu, "$1").toLowerCase().replace(/[\p{P}\p{Z}\s]/gu, "");

function premiere(media: AniListMedia) {
  const { year, month, day: date } = media.startDate ?? {};
  if (!year || !month || !date) return null;
  const value = `${year}-${String(month).padStart(2, "0")}-${String(date).padStart(2, "0")}`;
  return releaseDate(value) ? value : null;
}

function dateDistance(a?: string | null, b?: string | null) {
  const first = releaseDate(a ?? undefined), second = releaseDate(b ?? undefined);
  return first && second ? Math.abs(first.getTime() - second.getTime()) / day : Infinity;
}

function episodeAnchor(identity: AnimeIdentity, metadata: AnimeMetadata, start: string | null) {
  if (dateDistance(start, metadata.date) <= 2) {
    return { firstTmdbEpisode: identity.type === "movie" ? 0 : 1, firstProviderEpisode: 1, kind: "Season premiere" };
  }
  if (identity.type === "movie") return null;
  const nearby = metadata.episodes.map(episode => ({ episode: episode.episode_number, distance: dateDistance(start, episode.air_date) }))
    .filter(entry => entry.distance <= 2).sort((a, b) => a.distance - b.distance);
  if (nearby.length && nearby[0].distance !== nearby[1]?.distance) {
    return { firstTmdbEpisode: nearby[0].episode, firstProviderEpisode: 1, kind: "Split release premiere" };
  }
  if (identity.season > 1 && metadata.absoluteStart && dateDistance(start, metadata.seriesDate) <= 2) {
    return { firstTmdbEpisode: 1, firstProviderEpisode: metadata.absoluteStart, kind: "Series premiere and continuous numbering" };
  }
  return null;
}

export function rankCandidates(media: AniListMedia[], identity: AnimeIdentity, metadata: AnimeMetadata): Ranked[] {
  const keys = new Set(metadata.titles.map(titleKey));
  const n = identity.season;
  const seasonSuffix = new RegExp(`(?:\\s+(?:season\\s+${n}|${n}(?:st|nd|rd|th)\\s+season)|第${n}(?:期|シーズン))$`, "i");
  const splitSuffix = /\s*(?:[:\-–]\s*)?(?:part|cour)\s*\d+$/i;
  return media.flatMap((entry): Ranked[] => {
    if (identity.type === "movie" ? entry.format !== "MOVIE" : !["TV", "TV_SHORT", "ONA", "OVA", "SPECIAL"].includes(entry.format)) return [];
    const titles = [entry.title?.english, entry.title?.romaji, entry.title?.native, ...(entry.synonyms ?? [])]
      .filter((value): value is string => typeof value === "string" && !!value.trim()).map(value => value.normalize("NFKC").trim());
    const exact = titles.some(title => keys.has(titleKey(title)));
    const targetYear = Number((metadata.date ?? (n === 1 ? metadata.seriesDate : undefined))?.slice(0,4));
    const matchingYear = Number.isSafeInteger(targetYear) && targetYear > 0 && entry.startDate?.year === targetYear;
    // A release-year suffix distinguishes remakes; only normalize it when
    // both catalogs independently agree on the year.
    const yearNamed = !exact && (identity.type === "movie" || n === 1) && matchingYear && titles.some(title => {
      const suffix = title.match(/\s*\((\d{4})\)\s*$/);
      return !!suffix && Number(suffix[1]) === targetYear && keys.has(titleKey(title.slice(0,suffix.index)));
    });
    const namedPart = titles.some(title => splitSuffix.test(title) && keys.has(titleKey(title.replace(splitSuffix, "").replace(seasonSuffix, ""))));
    const normalized = !exact && (yearNamed || (identity.type === "tv" && titles.some(title => keys.has(titleKey(title.replace(splitSuffix, "").replace(seasonSuffix, ""))))));
    const related = !exact && !normalized && titles.some(title => [...keys].some(key => key.length >= 6 && titleKey(title).startsWith(key)));
    if (!exact && !normalized && !related) return [];

    const start = premiere(entry);
    let anchor = episodeAnchor(identity, metadata, start);
    const total = positive(entry.episodes) ? entry.episodes : null;
    // A small historic air-date discrepancy is acceptable only when the
    // complete first-season episode list, count, title, year and format agree.
    if (!anchor && identity.type === "tv" && n === 1 && (exact || yearNamed) &&
        matchingYear && ["TV", "TV_SHORT"].includes(entry.format) && entry.status === "FINISHED" &&
        total !== null && total === metadata.seasonCount && metadata.episodes.length === total &&
        metadata.episodes.every((episode,index) => episode.episode_number === index + 1) &&
        dateDistance(start, metadata.date) <= 31) {
      anchor = { firstTmdbEpisode: 1, firstProviderEpisode: 1, kind: "Matching release year, nearby premiere and complete episode count" };
    }
    const next = entry.nextAiringEpisode?.episode;
    const airing = entry.status === "RELEASING" || entry.status === "HIATUS" || positive(next);
    // Long-running shows may lack a final episode count and have slightly different historical premiere dates.
    if (!anchor && identity.type === "tv" && n === 1 && airing && (exact || yearNamed) && matchingYear &&
        ["TV", "TV_SHORT"].includes(entry.format) && dateDistance(start, metadata.date) <= 14 &&
        metadata.episodes[0]?.episode_number === 1 && dateDistance(start, metadata.episodes[0].air_date) <= 14) {
      anchor = { firstTmdbEpisode: 1, firstProviderEpisode: 1, kind: "Matching ongoing release year and nearby first episode" };
    }
    const episodeLimit = positive(next) ? Math.min(total ?? Infinity, next - 1) : airing ? null : total;
    let range: AnimeEpisodeRange | null = null;
    if (anchor && identity.type === "movie") range = { firstTmdbEpisode: 0, lastTmdbEpisode: 0, firstProviderEpisode: 1 };
    if (anchor && identity.type === "tv" && episodeLimit !== null && episodeLimit >= anchor.firstProviderEpisode) {
      const last = Math.min(metadata.lastEpisode, anchor.firstTmdbEpisode + episodeLimit - anchor.firstProviderEpisode);
      const available = new Set(metadata.episodes.map(episode => episode.episode_number));
      let contiguous = anchor.firstTmdbEpisode - 1;
      while (contiguous < last && available.has(contiguous + 1)) contiguous++;
      if (contiguous >= anchor.firstTmdbEpisode) range = { firstTmdbEpisode: anchor.firstTmdbEpisode, lastTmdbEpisode: contiguous, firstProviderEpisode: anchor.firstProviderEpisode };
    }

    // Unknown total: only use the contiguous, already-aired part of a matched first season.
    // Never guess through gaps or cache a future episode.
    if (anchor && identity.type === "tv" && n === 1 && !range && airing && episodeLimit === null &&
        (exact || yearNamed) && matchingYear && anchor.firstTmdbEpisode === 1 && anchor.firstProviderEpisode === 1) {
      let last = 0;
      for (const item of metadata.episodes) {
        const date = releaseDate(item.air_date);
        if (item.episode_number !== last + 1 || !date || date.getTime() > Date.now()) break;
        last++;
      }
      if (last > 0) range = { firstTmdbEpisode: 1, lastTmdbEpisode: last, firstProviderEpisode: 1 };
    }

    const evidence = [exact ? "Matching title or alias" : normalized ? (yearNamed ? "Matching title and release-year suffix" : "Matching title with season or part suffix") : "Related title"];
    const closeDate = dateDistance(start, metadata.date);
    let score = exact ? 50 : normalized ? 44 : 20;
    if (identity.type === "movie" || n === 1) {
      if (matchingYear) { score += 24; evidence.push("Release year agrees"); }
      else if (targetYear > 0 && entry.startDate?.year) { score -= 30; evidence.push("Different release year"); }
    }
    if (anchor) { score += 34; evidence.push(anchor.kind); }
    else if (closeDate <= 45) { score += 12; evidence.push("Nearby release date"); }
    const expected = anchor?.firstTmdbEpisode && metadata.seasonCount ? metadata.seasonCount - anchor.firstTmdbEpisode + 1 : null;
    if (expected && total === expected && anchor?.firstProviderEpisode === 1) { score += 12; evidence.push("Episode total agrees"); }
    else if (range && identity.type === "tv") { score += 6; evidence.push(airing ? "Confirmed aired episode range" : "Known episode range"); }
    else if (total && identity.type === "tv") evidence.push("Episode numbering needs review");
    const standardFormat = entry.format !== "OVA" && entry.format !== "SPECIAL";
    return [{ anilistId: entry.id, malId: positive(entry.idMal) ? entry.idMal : null, title: titles[0], alternateTitles: [...new Set(titles.slice(1))].filter(title => title !== titles[0]).slice(0, 3),
      format: entry.format, premiere: start, episodeCount: total, evidence, range, score, anchored: !!anchor && (exact || normalized),
      canAutoMap: standardFormat && entry.status !== "NOT_YET_RELEASED" && entry.status !== "CANCELLED", selectable: entry.status !== "NOT_YET_RELEASED" && entry.status !== "CANCELLED", anchorKind: anchor?.kind, namedPart, cacheForDay: airing }];
  }).sort((a, b) => b.score - a.score || a.anilistId - b.anilistId);
}

export function coversEpisode(range: AnimeEpisodeRange | null, episode: number) {
  return !!range && episode >= range.firstTmdbEpisode && episode <= range.lastTmdbEpisode;
}

// Only verified episode ranges compete. A later named part with a matching
// episode premiere also bounds the earlier release's range.
export function automaticCandidate(ranked: Ranked[], episode: number): Ranked | undefined {
  const eligible = ranked.filter(candidate => candidate.anchored && candidate.canAutoMap && candidate.range);
  const bounded = eligible.map(candidate => {
    const range = candidate.range!;
    const boundary = eligible.filter(other => other.namedPart && other.anchorKind === "Split release premiere" &&
      other.range!.firstTmdbEpisode > range.firstTmdbEpisode && other.range!.firstTmdbEpisode <= range.lastTmdbEpisode)
      .map(other => other.range!.firstTmdbEpisode).sort((a,b) => a-b)[0];
    return boundary ? { ...candidate, range: { ...range, lastTmdbEpisode: boundary - 1 } } : candidate;
  });
  const covering = bounded.filter(candidate => coversEpisode(candidate.range, episode));
  const direct = covering.filter(candidate => candidate.anchorKind !== "Series premiere and continuous numbering");
  const matches = direct.length ? direct : covering;
  return matches.length === 1 ? matches[0] : undefined;
}
