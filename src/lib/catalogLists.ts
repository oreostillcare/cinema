import type { MediaType } from "../api/tmdb";

export const catalogLists = {
  trending: "Trending Today",
  popular: "Popular",
  "top-rated": "Top Rated",
  genre: "Browse by Genre",
} as const;

export type CatalogList = keyof typeof catalogLists;
export const TMDB_PAGE_LIMIT = 500;

export const movieAndSeries: Array<{ label: string; value: MediaType }> = [
  { label: "Movies", value: "movie" },
  { label: "Series", value: "tv" },
];

export function catalogHref(list: CatalogList, type: MediaType, genreId?: number) {
  const path = `/browse/${list}/${type}`;
  return list === "genre" && genreId !== undefined ? `${path}?genre=${genreId}` : path;
}
