"use client";

import { useEffect, useState } from "react";
import type { SearchResult } from "@/api/tmdb";
import { Navbar } from "@/components/layout/Navbar";
import { PosterGrid } from "@/components/cards/PosterGrid";
import { ContinueWatching } from "@/components/rows/ContinueWatching";

const tabs = { watchlist: "Watchlist", favorite: "Favorites", history: "Watch History", viewed: "Recently Viewed" } as const;
type Tab = keyof typeof tabs;

export default function LibraryPage() {
  const [tab, setTab] = useState<Tab>("watchlist");
  const [items, setItems] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/library/${tab}`, { signal: controller.signal }).then(async r => { if (!r.ok) throw new Error("Could not load your library."); return r.json(); }).then(data => setItems(data.results)).catch(error => { if (!controller.signal.aborted) setError(error.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [tab]);
  return <><Navbar /><main className="cinema-content"><h1 className="text-3xl font-semibold mb-5">My Library</h1><div className="-mx-[var(--browse-gutter)]"><ContinueWatching /></div><div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Library collection">{Object.entries(tabs).map(([key, label]) => <button key={key} aria-pressed={tab === key} className={tab === key ? "cinema-primary text-sm" : "cinema-secondary"} onClick={() => { if (tab !== key) { setLoading(true); setError(""); setTab(key as Tab); } }}>{label}</button>)}</div>
    {loading ? <p role="status" className="text-zinc-400">Loading library…</p> : error ? <p role="alert" className="cinema-panel">{error}</p> : items.length ? <PosterGrid items={items} /> : <div className="cinema-panel text-sm text-zinc-400">Your {tabs[tab].toLowerCase()} is empty.</div>}
  </main></>;
}
