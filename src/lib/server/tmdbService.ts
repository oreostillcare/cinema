import "server-only";
import ServiceError from "./ServiceError";
import { createTmdbClient } from "./tmdbClient";
import { normalizeSearchResult, getKnownForScore } from "./tmdbTransforms";
import { enrichRatings } from "./imdb/enrichment";
import { getImdbTopRated } from "./imdb/top-rated";
import { TMDB_PAGE_LIMIT } from "../catalogLists";
import type { TmdbParams } from "./cache/keys";
const IMG_BASE = "https://image.tmdb.org/t/p/w500";
const IMG_BASE_ORIGINAL = "https://image.tmdb.org/t/p/original";

function normalizeResults(results: any[], type?: "movie" | "tv") {
  return enrichRatings(results.filter(r => r.media_type !== "person"), type).map(normalizeSearchResult);
}

async function getListPage(path: string, page: number, type?: "movie" | "tv", params: TmdbParams = {}) {
  const { data } = await createTmdbClient().get(path, { params: { ...params, page: page > 1 ? page : undefined } });
  const results = normalizeResults(data?.results ?? [], type);
  const lastPage = Math.min(Number(data?.total_pages ?? page), TMDB_PAGE_LIMIT);
  const nextPage = Number(data?.page ?? page) === page && page < lastPage ? page + 1 : null;
  return { results, nextPage };
}

export async function discoverCatalog(category: string, type: "movie" | "tv", query: Record<string, string | string[]>) {
  const params: TmdbParams = { include_adult: false, sort_by: query.sort === "rating" ? "vote_average.desc" : query.sort === "recent" ? (type === "movie" ? "primary_release_date.desc" : "first_air_date.desc") : "popularity.desc" };
  if (query.sort === "rating") params["vote_count.gte"] = 50;
  if (query.year) params[type === "movie" ? "primary_release_year" : "first_air_date_year"] = Number(query.year);
  if (query.genre) params.with_genres = String(query.genre);
  if (query.language) params.with_original_language = String(query.language);
  if (query.country) params.with_origin_country = String(query.country);
  if (query.rating) params["vote_average.gte"] = Number(query.rating);
  if (category === "anime" || category === "airing") {
    params.with_genres = query.genre && query.genre !== "16" ? `16,${query.genre}` : "16";
    params.with_original_language = "ja";
    params.with_origin_country = "JP";
    if (category === "airing") {
      params.with_status = "0";
      params["air_date.gte"] = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
      params["air_date.lte"] = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    }
  }
  if (category === "kdrama" || category === "asian") {
    params.with_origin_country = category === "kdrama" ? "KR" : query.country ? String(query.country) : "KR|JP|CN|TW|HK|TH|PH";
    params.with_genres = query.genre && query.genre !== "18" ? `18,${query.genre}` : "18";
  }
  if (category === "recent" && !query.year) {
    const now = new Date();
    const to = now.toISOString().slice(0, 10);
    const from = new Date(now.getTime() - 90 * 86400000).toISOString().slice(0, 10);
    params[type === "movie" ? "primary_release_date.gte" : "first_air_date.gte"] = from;
    params[type === "movie" ? "primary_release_date.lte" : "first_air_date.lte"] = to;
  }
  return getListPage(`/discover/${type}`, Number(query.page ?? 1), type, params);
}

export async function search(
  query: string,
  type: "multi" | "movie" | "tv" = "multi"
) {
  const endpoint =
    type === "movie"
      ? "/search/movie"
      : type === "tv"
      ? "/search/tv"
      : "/search/multi";

  try {
    const { data } = await createTmdbClient().get(endpoint, {
      params: { query, include_adult: false },
    });
    const results = normalizeResults(data?.results ?? [], type === "multi" ? undefined : type);
    return { results };
  } catch (err: any) {
    throw ServiceError.internalServerError(`TMDB search failed: ${err.message}`);
  }
}

export async function getTrending(
  type: "all" | "movie" | "tv" = "all",
  window: "day" | "week" = "day",
  page = 1,
) {
  try {
    return await getListPage(`/trending/${type}/${window}`, page, type === "all" ? undefined : type, { include_adult: false });
  } catch (err: any) {
    throw ServiceError.internalServerError(`TMDB trending failed: ${err.message}`);
  }
}

export async function getPopular(type: "movie" | "tv", page = 1) {
  try {
    return await getListPage(`/${type}/popular`, page, type);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected error";
    throw ServiceError.internalServerError(`TMDB popular failed: ${message}`);
  }
}

export async function getMovieDetails(tmdbId: number) {
  try {
    const { data } = await createTmdbClient().get(`/movie/${tmdbId}`, {
      params: { append_to_response: "credits,videos" },
    });
    return enrichRatings([data], "movie", { path: `/movie/${tmdbId}`, params: { append_to_response: "credits,videos" } })[0];
  } catch (err: any) {
    if (err?.response?.status === 404) {
      throw ServiceError.notFound(`Movie not found: ${tmdbId}`);
    }
    throw ServiceError.internalServerError(`TMDB movie details failed: ${err.message}`);
  }
}

export async function getTvDetails(tmdbId: number) {
  try {
    const { data } = await createTmdbClient().get(`/tv/${tmdbId}`, {
      params: { append_to_response: "credits,videos,external_ids" },
    });
    return enrichRatings([data], "tv", { path: `/tv/${tmdbId}`, params: { append_to_response: "credits,videos,external_ids" } })[0];
  } catch (err: any) {
    if (err?.response?.status === 404) {
      throw ServiceError.notFound(`TV show not found: ${tmdbId}`);
    }
    throw ServiceError.internalServerError(`TMDB tv details failed: ${err.message}`);
  }
}

export async function getTvSeasonDetails(tmdbId: number, season: number) {
  try {
    const { data } = await createTmdbClient().get(`/tv/${tmdbId}/season/${season}`);
    return data;
  } catch (err: any) {
    if (err?.response?.status === 404) {
      throw ServiceError.notFound(`Season not found: tv=${tmdbId} season=${season}`);
    }
    throw ServiceError.internalServerError(`TMDB season details failed: ${err.message}`);
  }
}

export async function getTvAllEpisodes(tmdbId: number) {
  const tv = await getTvDetails(tmdbId);
  const seasons: Array<{ season_number: number; id?: number; name?: string }> =
    Array.isArray(tv?.seasons) ? tv.seasons : [];

  if (seasons.length === 0) {
    return { tmdbId, tvId: tv?.id ?? tmdbId, episodes: [], totalEpisodes: 0, totalSeasons: 0 };
  }

  try {
    const seasonDetails = await Promise.all(
      seasons.map(async (s) => {
        const seasonNumber = Number(s.season_number);
        const { data } = await createTmdbClient().get(`/tv/${tmdbId}/season/${seasonNumber}`);
        return { seasonNumber, data };
      })
    );

    const episodes = seasonDetails.flatMap(({ seasonNumber, data }) => {
      const eps = Array.isArray(data?.episodes) ? data.episodes : [];
      return eps.map((ep: any) => ({
        tvId: tmdbId,
        season: seasonNumber,
        episode: ep.episode_number,
        id: ep.id,
        name: ep.name ?? "",
        overview: ep.overview ?? "",
        air_date: ep.air_date ?? null,
        still: ep.still_path ? `${IMG_BASE}${ep.still_path}` : null,
        runtime: ep.runtime ?? null,
      }));
    });

    episodes.sort((a, b) => a.season - b.season || a.episode - b.episode);

    return {
      tmdbId,
      tvId: tv?.id ?? tmdbId,
      episodes,
      totalEpisodes: episodes.length,
      totalSeasons: seasons.length,
    };
  } catch (err: any) {
    if (err?.response?.status === 404) {
      throw ServiceError.notFound(`Episodes not found: tv=${tmdbId}`);
    }
    throw ServiceError.internalServerError(`TMDB all episodes failed: ${err.message}`);
  }
}

export async function getRecommendations(tmdbId: number, type: "movie" | "tv") {
  try {
    const { data } = await createTmdbClient().get(`/${type}/${tmdbId}/recommendations`);
    const results = normalizeResults(data?.results ?? [], type);
    return { results };
  } catch (err: any) {
    if (err?.response?.status === 404) {
      throw ServiceError.notFound(`${type === "movie" ? "Movie" : "TV show"} not found: ${tmdbId}`);
    }
    throw ServiceError.internalServerError(`TMDB recommendations failed: ${err.message}`);
  }
}

export async function getCollection(collectionId: number) {
  try {
    const { data } = await createTmdbClient().get(`/collection/${collectionId}`);
    const parts = enrichRatings(data?.parts ?? [], "movie")
      .map((part: any) => normalizeSearchResult({ ...part, media_type: "movie" }))
      .sort((a: any, b: any) => (a.year ?? "9999").localeCompare(b.year ?? "9999"));

    return {
      id: data?.id,
      name: data?.name ?? "",
      overview: data?.overview ?? "",
      poster: data?.poster_path ? `${IMG_BASE}${data.poster_path}` : null,
      backdrop: data?.backdrop_path ? `${IMG_BASE_ORIGINAL}${data.backdrop_path}` : null,
      parts,
    };
  } catch (err: any) {
    if (err?.response?.status === 404) {
      throw ServiceError.notFound(`Collection not found: ${collectionId}`);
    }
    throw ServiceError.internalServerError(`TMDB collection failed: ${err.message}`);
  }
}

export async function getImages(tmdbId: number, type: "movie" | "tv") {
  try {
    const { data } = await createTmdbClient().get(`/${type}/${tmdbId}/images`, {
      params: { include_image_language: "en,null" },
    });
    const logos = (data?.logos ?? []) as any[];
    const sorted = logos
      .filter((l: any) => l.file_path)
      .sort((a: any, b: any) => (b.vote_average ?? 0) - (a.vote_average ?? 0));
    const logo = sorted.find((l: any) => l.file_path?.endsWith(".png")) ?? sorted[0] ?? null;
    return {
      logoUrl: logo ? `https://image.tmdb.org/t/p/w500${logo.file_path}` : null,
    };
  } catch {
    return { logoUrl: null };
  }
}

export async function getTopRated(type: "movie" | "tv", page?: number) {
  if (page === undefined) {
    try {
      const results = getImdbTopRated(type);
      if (results.length) return { results, nextPage: 1, rankingSource: "imdb" as const };
    } catch {
      console.warn("Saved IMDb top-rated list could not be read; using TMDB top-rated fallback");
    }
  }
  try {
    return { ...await getListPage(`/${type}/top_rated`, page ?? 1, type), rankingSource: "tmdb" as const };
  } catch (err: any) {
    throw ServiceError.internalServerError(`TMDB top rated failed: ${err.message}`);
  }
}

export async function getGenres(type: "movie" | "tv") {
  try {
    const { data } = await createTmdbClient().get(`/genre/${type}/list`);
    return { genres: data?.genres ?? [] };
  } catch (err: any) {
    throw ServiceError.internalServerError(`TMDB genres failed: ${err.message}`);
  }
}

export async function discoverByGenre(type: "movie" | "tv", genreId: number, page = 1) {
  try {
    return await getListPage(`/discover/${type}`, page, type, {
      with_genres: genreId, sort_by: "popularity.desc", include_adult: false,
    });
  } catch (err: any) {
    throw ServiceError.internalServerError(`TMDB discover failed: ${err.message}`);
  }
}

export async function getPersonDetails(personId: number) {
  try {
    const { data } = await createTmdbClient().get(`/person/${personId}`, {
      params: { append_to_response: "combined_credits" },
    });

    const cast = enrichRatings((data?.combined_credits?.cast ?? []) as any[]);

    const dedupe = (arr: any[]) =>
      arr.filter((c, i, a) => a.findIndex((x: any) => x.id === c.id && x.media_type === c.media_type) === i);

    const knownFor = dedupe(
      cast
        .map((c) => ({ ...c, knownForScore: getKnownForScore(c) }))
        .filter((c) => c.knownForScore !== null)
    )
      .sort((a: any, b: any) => b.knownForScore - a.knownForScore)
      .slice(0, 12)
      .map(normalizeSearchResult);

    const allCredits = dedupe(cast.filter((c) => c.poster_path));

    const movies = allCredits
      .filter((c: any) => c.media_type === "movie")
      .sort((a: any, b: any) => (b.release_date ?? "").localeCompare(a.release_date ?? ""))
      .map(normalizeSearchResult);

    const shows = allCredits
      .filter((c: any) => c.media_type === "tv")
      .sort((a: any, b: any) => (b.first_air_date ?? "").localeCompare(a.first_air_date ?? ""))
      .map(normalizeSearchResult);

    return {
      id: data.id,
      name: data.name,
      biography: data.biography,
      birthday: data.birthday,
      place_of_birth: data.place_of_birth,
      known_for_department: data.known_for_department,
      profile_path: data.profile_path,
      knownFor,
      movies,
      shows,
    };
  } catch (err: any) {
    if (err?.response?.status === 404) {
      throw ServiceError.notFound(`Person not found: ${personId}`);
    }
    throw ServiceError.internalServerError(`TMDB person details failed: ${err.message}`);
  }
}
