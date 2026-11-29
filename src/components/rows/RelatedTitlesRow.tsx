import Link from "next/link";
import type { SearchResult } from "../../api/tmdb";
import { LiveRating } from "../ui/LiveRating";
import { CardRow } from "./CardRow";

export function RelatedTitlesRow({ items, currentMovie }: {
  items: SearchResult[];
  currentMovie?: number;
}) {
  return (
    <CardRow
      pageByVisibleCards
      className="[--related-card-width:min(68vw,19.5rem)] [--card-row-arrow-top:calc(var(--related-card-width)*9/32)] sm:[--related-card-width:min(36vw,19.5rem)] lg:[--related-card-width:min(21vw,19.5rem)]"
    >
      {items.map(item => {
        const isCurrent = item.type === "movie" && item.id === currentMovie;
        const artwork = item.backdrop ?? item.poster;

        return (
          <Link
            scroll={false}
            prefetch={false}
            key={`${item.type}:${item.id}`}
            href={`/title/${item.type}/${item.id}`}
            aria-current={isCurrent ? "page" : undefined}
            className="group w-(--related-card-width) shrink-0 rounded-xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
          >
            <div className={`relative aspect-video overflow-hidden rounded-xl border bg-zinc-900 transition-colors ${isCurrent ? "border-white/65" : "border-white/12 group-hover:border-white/35"}`}>
              {artwork && (
                <img
                  src={artwork}
                  alt=""
                  className={`h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.035] ${item.backdrop ? "" : "object-top"}`}
                  loading="lazy"
                  decoding="async"
                />
              )}
            </div>
            <div className="mt-2.5 px-0.5">
              <div className="line-clamp-2 text-sm leading-snug font-semibold text-white sm:text-base" title={item.title}>{item.title}</div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-zinc-400">
                {item.year && <span>{item.year}</span>}
                <LiveRating item={item} separator={item.year ? "·" : undefined} />
              </div>
            </div>
          </Link>
        );
      })}
    </CardRow>
  );
}
