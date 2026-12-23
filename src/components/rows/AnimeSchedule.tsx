"use client";

import { useEffect, useState } from "react";

type Anime = { id: number; title: { english: string | null; romaji: string }; coverImage: { large: string }; nextAiringEpisode: { episode: number; airingAt: number } | null; averageScore: number | null; siteUrl: string };

export function AnimeSchedule() {
  const [items, setItems] = useState<Anime[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/anilist", { signal: controller.signal }).then(r => r.json()).then(data => setItems(data.results ?? [])).catch(() => {});
    return () => controller.abort();
  }, []);
  if (!items.length) return null;
  return <section className="mt-8"><h2 className="mb-4 text-xl font-semibold">Airing Schedule <span className="text-xs font-normal text-zinc-400">via AniList</span></h2><div className="flex gap-4 overflow-x-auto pb-3">
    {items.map(item => <a key={item.id} href={`https://anilist.co/anime/${item.id}`} target="_blank" rel="noreferrer" className="cinema-poster w-36 shrink-0">
      <div className="cinema-poster-art"><img src={item.coverImage.large} alt="" width={144} height={216} loading="lazy" /></div>
      <p className="mt-2 line-clamp-2 text-sm font-medium">{item.title.english || item.title.romaji}</p>
      {item.nextAiringEpisode && <p className="mt-1 text-xs text-zinc-400">Ep. {item.nextAiringEpisode.episode} · {new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(item.nextAiringEpisode.airingAt * 1000)}</p>}
    </a>)}
  </div></section>;
}
