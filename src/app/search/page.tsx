"use client";

import { useState } from "react";
import { Navbar } from "@/components/layout/Navbar";
import { PosterGrid } from "@/components/cards/PosterGrid";
import useDebounce from "@/hooks/useDebounce";
import { useTmdbSearch } from "@/hooks/useTmdbSearch";

export default function SearchPage() {
  const [q, setQ] = useState("");
  const [type, setType] = useState<"multi" | "movie" | "tv">("multi");
  const query = useDebounce(q.trim(), 350);
  const { results, loading, error } = useTmdbSearch({ query, type, enabled: query.length >= 2 });
  return <><Navbar /><main className="cinema-content"><h1 className="mb-6 text-3xl font-semibold">Search</h1><div className="mb-8 flex flex-wrap items-end gap-3"><label className="grow text-sm text-zinc-400">Title<input type="search" value={q} onChange={e => setQ(e.target.value)} maxLength={120} className="cinema-input mt-1" placeholder="Find movies or series…" /></label><label className="text-sm text-zinc-400">Format<select value={type} onChange={e => setType(e.target.value as typeof type)} className="cinema-input mt-1"><option value="multi">All titles</option><option value="movie">Movies</option><option value="tv">TV series</option></select></label></div>{loading ? <p role="status">Searching…</p> : error ? <p role="alert" className="cinema-panel text-sm">{error}</p> : results.length ? <PosterGrid items={results} /> : <p className="text-sm text-zinc-400">{query.length >= 2 ? "No matching titles found." : "Enter at least two characters to search."}</p>}</main></>;
}
