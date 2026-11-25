import { type ReactNode, useEffect, useState } from "react";
import { type SearchResult } from "../../api/tmdb";
import { CardRow } from "./CardRow";
import { MediaCard, mediaCardSizes, type MediaCardVariant } from "../cards/MediaCard";

export function PosterCarousel({
  title,
  items,
  onOpen,
  rightContent,
  children,
  resetKey,
  positionKey,
  scrollItems,
  cardVariant = "poster",
  sectionClassName = "px-[var(--home-gutter,1rem)] py-6 sm:px-[var(--home-gutter,1.5rem)]",
  loading = false,
}: {
  title: ReactNode;
  items: SearchResult[];
  onOpen: (item: SearchResult) => void;
  rightContent?: ReactNode;
  children?: ReactNode;
  resetKey?: unknown;
  positionKey?: string;
  scrollItems?: number;
  cardVariant?: MediaCardVariant;
  sectionClassName?: string;
  loading?: boolean;
}) {
  const cinematic = cardVariant === "cinematic";
  const preloadPageSize = cardVariant === "poster" ? 0 : scrollItems ?? (cinematic ? 3 : 4);
  const initialEagerImageCount = preloadPageSize * 2;
  const [eagerImageCount, setEagerImageCount] = useState(initialEagerImageCount);
  const { width, aspect } = mediaCardSizes[cardVariant];

  useEffect(() => {
    setEagerImageCount(initialEagerImageCount);
  }, [initialEagerImageCount, resetKey, items.length]);

  if (!items.length && !loading) return null;

  const preloadMoreImages = () => {
    if (!preloadPageSize) return;
    setEagerImageCount(count => Math.min(items.length, count + preloadPageSize));
  };

  return (
    <section className={sectionClassName} aria-busy={loading}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 sm:mb-5">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <div className="h-5 w-1 rounded-full bg-[#e50914]" />
          <h2 className={`font-bold text-white ${cinematic ? "text-lg tracking-tight sm:text-2xl" : "text-base sm:text-lg"}`}>{title}</h2>
        </div>
        {rightContent}
      </div>
      {children}
      {loading && !items.length ? (
        <div role="status" aria-label="Loading titles" className="flex gap-4 overflow-hidden animate-pulse">
          {Array.from({ length: scrollItems ?? 4 }, (_, index) => (
            <div key={index} aria-hidden="true" className={`shrink-0 ${width}`}>
              <div className={`rounded-xl bg-white/5 ${aspect}`} />
              {!cinematic && <div className="mt-3 h-4 w-2/3 rounded bg-white/5" />}
            </div>
          ))}
        </div>
      ) : (
        <CardRow
          key={positionKey}
          resetKey={resetKey}
          positionKey={positionKey}
          scrollItems={scrollItems}
          pageByVisibleCards={cinematic}
          onScrollIntent={preloadMoreImages}
        >
          {items.map((item, idx) => (
            <MediaCard
              key={`${item.type}:${item.id}`}
              item={item}
              onClick={() => onOpen(item)}
              rank={cinematic ? idx + 1 : undefined}
              variant={cardVariant}
              imageLoading={idx < eagerImageCount ? "eager" : "lazy"}
            />
          ))}
        </CardRow>
      )}
    </section>
  );
}
