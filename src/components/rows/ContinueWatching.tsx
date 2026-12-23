"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { SearchResult } from "@/api/tmdb";
import { playerHref } from "@/lib/playerNavigation";

export type Progress = { type: "movie" | "tv"; id: number; season: number; episode: number; position: number; duration: number; watched: number };

export function ContinueWatching() {
  const [items, setItems] = useState<{ title: SearchResult; progress: Progress }[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      const [history, progress] = await Promise.all(["/api/recently-played", "/api/progress"].map(url => fetch(url, { signal: controller.signal }).then(r => r.json())));
      const titles = new Map<string, SearchResult>((history.results ?? []).map((title: SearchResult) => [`${title.type}:${title.id}`, title]));
      const records: Progress[] = progress.results ?? [];
      setItems(records.filter(p => !p.watched && p.position > 0 && titles.has(`${p.type}:${p.id}`)).slice(0, 12).map(p => ({ title: titles.get(`${p.type}:${p.id}`)!, progress: p })));
    };
    void load().catch(() => {});
    return () => controller.abort();
  }, []);
  if (!items.length) return null;
  return <section className="px-[var(--browse-gutter)] py-5"><h2 className="mb-4 text-xl font-semibold">Continue Watching</h2><div className="flex gap-4 overflow-x-auto pb-2">
    {items.map(({ title, progress: p }) => <Link prefetch={false} key={`${p.type}:${p.id}:${p.season}:${p.episode}`} href={playerHref(p.type, p.id, p.season, p.episode)} className="group w-[min(68vw,280px)] shrink-0 rounded-xl">
      <div className="relative aspect-video overflow-hidden rounded-xl bg-zinc-900">{(title.backdrop || title.poster) && <img src={title.backdrop || title.poster!} alt="" width={480} height={270} loading="lazy" className="h-full w-full object-cover" />}<div className="absolute bottom-0 left-0 right-0 h-1.5 bg-white/30"><div className="h-full bg-violet-400" style={{ width: `${Math.min(100, p.position / p.duration * 100)}%` }} /></div></div>
      <p className="mt-2 truncate text-sm font-medium group-hover:text-violet-300">{title.title}</p><p className="text-xs text-zinc-400">{p.type === "tv" && `S${p.season} E${p.episode} · `}{Math.ceil((p.duration - p.position) / 60)} min left</p>
    </Link>)}
  </div></section>;
}
