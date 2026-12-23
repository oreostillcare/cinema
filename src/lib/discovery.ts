export const categories = {
  movies: "Movies", series: "TV Series", anime: "Anime", airing: "Airing Anime", kdrama: "Korean Dramas", asian: "Asian Dramas", recent: "Recent Releases",
} as const;
export type Category = keyof typeof categories;
export const defaultMediaType = (category: Category) => category === "movies" || category === "recent" ? "movie" : "tv";
