import Link from "next/link";
import type { SearchResult } from "@/api/tmdb";
import { LiveRating } from "../ui/LiveRating";

export function PosterGrid({ items }: { items: SearchResult[] }) {
  return <ul className="cinema-grid">{items.map(item => <li key={`${item.type}:${item.id}`} className="min-w-0">
    <Link href={`/title/${item.type}/${item.id}`} prefetch={false} className="cinema-poster">
      <div className="cinema-poster-art relative"><span aria-hidden="true" className="p-3 text-center text-sm text-zinc-400">{item.title}</span>{item.poster && <img src={item.poster} srcSet={item.poster.includes("image.tmdb.org/t/p/w500/") ? `${item.poster.replace("/w500/", "/w342/")} 342w, ${item.poster} 500w` : undefined} sizes="(max-width: 640px) 45vw, 210px" alt="" width={500} height={750} loading="lazy" decoding="async" className="absolute inset-0" onError={e => { e.currentTarget.hidden = true; }} />}</div>
      <p className="mt-2 truncate text-sm font-medium" title={item.title}>{item.title}</p>
      <div className="mt-1 flex items-center justify-between gap-2 text-xs text-zinc-400"><span>{item.year || ""}</span><LiveRating item={item} /></div>
    </Link>
  </li>)}</ul>;
}
