"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { categories, defaultMediaType, type Category } from "@/lib/discovery";
import { getGenresTmdb, type Genre, type MediaType, type SearchResult } from "@/api/tmdb";
import { Navbar } from "../layout/Navbar";
import { Attribution } from "../layout/Attribution";
import { PosterGrid } from "../cards/PosterGrid";
import { catalogSorts } from "@/lib/catalogSort";

export function DiscoveryPage({ category }: { category: Category }) {
  const router = useRouter();
  const search = useSearchParams();
  const type: MediaType = category === "movies" || category === "series" || category === "kdrama" || category === "asian" || category === "airing" ? defaultMediaType(category) : search.get("type") === "movie" ? "movie" : search.get("type") === "tv" ? "tv" : defaultMediaType(category);
  const [genres, setGenres] = useState<Genre[]>([]);
  const [items, setItems] = useState<SearchResult[]>([]);
  const [nextPage, setNextPage] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const page = Math.max(1, Number(search.get("page")) || 1);
  const filterKeys = ["genre", "year", "language", "country", "rating", "sort"];
  const params = new URLSearchParams({ category, type, page: String(page) });
  for (const key of filterKeys) { const value = search.get(key); if (value) params.set(key, value); }
  const query = params.toString();
  useEffect(() => {
    const controller = new AbortController();
    getGenresTmdb(type, controller.signal).then(data => setGenres(data.genres)).catch(() => {});
    return () => controller.abort();
  }, [type]);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError("");
    fetch(`/api/discover?${query}`, { signal: controller.signal }).then(async r => {
      if (!r.ok) throw new Error("Unable to load titles. Check the TMDB connection or change your filters.");
      return r.json();
    }).then(data => { if (!controller.signal.aborted) { setItems(data.results); setNextPage(data.nextPage); } }).catch(e => { if (!controller.signal.aborted) { setItems([]); setError(e.message); } }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [query, retry]);
  function change(key: string, value: string) {
    const next = new URLSearchParams(search.toString());
    if (key !== "page") next.delete("page");
    if (key === "type") next.delete("genre");
    if (value) next.set(key, value); else next.delete(key);
    router.replace(`/discover/${category}?${next}`, { scroll: key === "page" });
  }
  const options = Array.from({ length: 110 }, (_, index) => new Date().getFullYear() - index);
  return <><Navbar /><main className="cinema-content">
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{categories[category]}</h1></div><div className="flex flex-wrap gap-2">{(category === "anime" || category === "airing") && <Link href={category === "anime" ? "/discover/airing" : "/discover/anime"} className="cinema-secondary">{category === "anime" ? "Currently Airing" : "Popular Anime"}</Link>}{(category === "kdrama" || category === "asian") && <Link href={category === "kdrama" ? "/discover/asian" : "/discover/kdrama"} className="cinema-secondary">{category === "kdrama" ? "Asian Dramas" : "Korean Dramas"}</Link>}</div></div>
    <div className="mb-7 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {(category === "anime" || category === "recent") && <label className="text-xs text-zinc-400">Format<select className="cinema-input mt-1" value={type} onChange={e => change("type", e.target.value)}><option value="tv">Series</option><option value="movie">Movies</option></select></label>}
      <label className="text-xs text-zinc-400">Genre<select className="cinema-input mt-1" value={search.get("genre") ?? ""} onChange={e => change("genre", e.target.value)}><option value="">All genres</option>{genres.map(genre => <option key={genre.id} value={genre.id}>{genre.name}</option>)}</select></label>
      <label className="text-xs text-zinc-400">Release Year<select className="cinema-input mt-1" value={search.get("year") ?? ""} onChange={e => change("year", e.target.value)}><option value="">Any year</option>{options.map(year => <option key={year}>{year}</option>)}</select></label>
      {!["anime", "airing"].includes(category) && <label className="text-xs text-zinc-400">Language<select className="cinema-input mt-1" value={search.get("language") ?? ""} onChange={e => change("language", e.target.value)}><option value="">Any language</option>{[["en","English"],["ko","Korean"],["ja","Japanese"],["zh","Chinese"],["th","Thai"],["tl","Filipino"],["es","Spanish"]].map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select></label>}
      {!["anime", "airing", "kdrama"].includes(category) && <label className="text-xs text-zinc-400">Country<select className="cinema-input mt-1" value={search.get("country") ?? ""} onChange={e => change("country", e.target.value)}><option value="">Any country</option>{[["US","United States"],["KR","South Korea"],["JP","Japan"],["CN","China"],["TW","Taiwan"],["TH","Thailand"],["PH","Philippines"]].filter(([code]) => category !== "asian" || code !== "US").map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select></label>}
      <label className="text-xs text-zinc-400">Minimum Rating<select className="cinema-input mt-1" value={search.get("rating") ?? ""} onChange={e => change("rating", e.target.value)}><option value="">Any rating</option>{[5,6,7,8,9].map(r => <option key={r} value={r}>{r}+</option>)}</select></label>
      <label className="text-xs text-zinc-400">Sort By<select className="cinema-input mt-1" value={search.get("sort") ?? "popular"} onChange={e => change("sort", e.target.value)}>{catalogSorts.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
    </div>
    {filterKeys.some(key=>search.has(key))&&<div className="mb-4 text-right"><button className="cinema-secondary text-sm" type="button" onClick={()=>router.replace(`/discover/${category}${category==="anime"||category==="recent"?`?type=${type}`:""}`,{scroll:false})}>Clear filters</button></div>}
    {loading ? <div className="cinema-grid" role="status" aria-label="Loading titles">{Array.from({ length: 12 }, (_, i) => <div key={i} className="cinema-poster-art motion-safe:animate-pulse" />)}</div> : error ? <div className="cinema-panel text-sm text-zinc-300" role="alert">{error}<button className="cinema-secondary ml-3" onClick={() => setRetry(value => value + 1)}>Retry</button></div> : items.length ? <><PosterGrid items={items} /><div className="mt-8 flex items-center justify-center gap-4"><button className="cinema-secondary" disabled={page <= 1} onClick={() => change("page", String(page - 1))}>Previous</button><span className="text-sm text-zinc-400">Page {page}</span><button className="cinema-secondary" disabled={!nextPage} onClick={() => change("page", String(nextPage))}>Next</button></div></> : <p className="cinema-panel text-zinc-400">No titles match these filters.</p>}

    <Attribution />
  </main></>;
}
