import apiClient from "./axiosInstance";
import type { MediaRating } from "../lib/ratings";

export type MediaType = "movie" | "tv";

export interface SearchResult {
  id: number;
  type: MediaType;
  title: string;
  year: string | null;
  poster: string | null;
  backdrop: string | null;
  overview: string;
  vote_average: number | null;
  vote_count?: number | null;
  popularity?: number;
  rating?: MediaRating;
  genres: string [];
  originalLanguage?: string | null;
  countries?: string[];
}

export interface SearchResponse {
  results: SearchResult[];
}

export const searchTmdb = async (
  q: string,
  type: "multi" | "movie" | "tv" = "multi",
  signal?: AbortSignal,
) => {
  const res = await apiClient.get<SearchResponse>("/tmdb/search", {
    params: { q, type },
    signal,
  });
  return res.data;
};

export interface CatalogPageResponse {
  results: SearchResult[];
  nextPage: number | null;
}

export const trendingTmdb = async (
  type: "all" | "movie" | "tv" = "all",
  window: "day" | "week" = "day",
  page?: number,
  signal?: AbortSignal,
) => {
  const res = await apiClient.get<CatalogPageResponse>("/tmdb/trending", {
    params: { type, window, page },
    signal,
  });
  return res.data;
};

export const popularTmdb = async (type: MediaType, page?: number, signal?: AbortSignal) => {
  const res = await apiClient.get<CatalogPageResponse>(`/tmdb/popular/${type}`, { params: { page }, signal });
  return res.data;
};

export const recommendationsTmdb = async (
  type: "movie" | "tv",
  tmdbId: number
) => {
  const res = await apiClient.get<{ results: SearchResult[] }>(
    `/tmdb/${type}/${tmdbId}/recommendations`
  );
  return res.data;
};

export interface CollectionResponse {
  id: number;
  name: string;
  overview: string;
  poster: string | null;
  backdrop: string | null;
  parts: SearchResult[];
}

export const getCollectionTmdb = async (collectionId: number) => {
  const res = await apiClient.get<CollectionResponse>(`/tmdb/collection/${collectionId}`);
  return res.data;
};

export const getTitleImages = async (type: "movie" | "tv", tmdbId: number) => {
  const res = await apiClient.get<{ logoUrl: string | null }>(
    `/tmdb/${type}/${tmdbId}/images`
  );
  return res.data;
};

export interface TopRatedResponse extends CatalogPageResponse {
  rankingSource: "imdb" | "tmdb";
}

export const topRatedTmdb = async (type: MediaType, page?: number, signal?: AbortSignal) => {
  const res = await apiClient.get<TopRatedResponse>(`/tmdb/top-rated/${type}`, { params: { page }, signal });
  return res.data;
};

export type Genre = { id: number; name: string };

export const getGenresTmdb = async (type: MediaType, signal?: AbortSignal) => {
  const res = await apiClient.get<{ genres: Genre[] }>(`/tmdb/genres/${type}`, { signal });
  return res.data;
};

export const discoverByGenreTmdb = async (type: MediaType, genreId: number, page?: number, signal?: AbortSignal) => {
  const res = await apiClient.get<CatalogPageResponse>(`/tmdb/discover/${type}/${genreId}`, { params: { page }, signal });
  return res.data;
};

export type PersonDetails = {
  id: number;
  name: string;
  biography?: string;
  birthday?: string;
  place_of_birth?: string;
  known_for_department?: string;
  profile_path?: string | null;
  knownFor: SearchResult[];
  movies: SearchResult[];
  shows: SearchResult[];
};
 
export const getPersonDetailsTmdb = async (personId: number) => {
  const res = await apiClient.get<PersonDetails>(`/tmdb/person/${personId}`);
  return res.data;
};
 
