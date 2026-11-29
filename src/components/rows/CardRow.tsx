import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "../ui/Icons";
import { getBrowsePosition, saveBrowsePosition } from "../../lib/browseState";

export function CardRow({ children, className, scrollItems, pageByVisibleCards, resetKey, positionKey, onScrollIntent }: {
  children: ReactNode;
  className?: string;
  scrollItems?: number;
  pageByVisibleCards?: boolean;
  resetKey?: unknown;
  positionKey?: string;
  onScrollIntent?: (dir: "left" | "right") => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScroll, setCanScroll] = useState(false);

  useLayoutEffect(() => {
    const row = scrollRef.current;
    if (!row) return;
    const measure = () => setCanScroll(row.scrollWidth > row.clientWidth);
    const observer = new ResizeObserver(measure);
    measure();
    observer.observe(row);
    return () => observer.disconnect();
  }, [children]);

  useLayoutEffect(() => {
    if (positionKey) {
      scrollRef.current?.scrollTo({ left: getBrowsePosition(positionKey), behavior: "instant" });
      return;
    }
    if (resetKey === undefined) return;
    scrollRef.current?.scrollTo({ left: 0, behavior: "smooth" });
  }, [resetKey, positionKey]);

  const scroll = (dir: "left" | "right") => {
    const row = scrollRef.current;
    if (!row) return;
    onScrollIntent?.(dir);

    const firstCard = row.firstElementChild;
    const gap = Number.parseFloat(window.getComputedStyle(row).columnGap) || 0;
    const itemWidth = firstCard?.getBoundingClientRect().width ?? 0;
    const step = itemWidth + gap;
    const cardsPerPage = pageByVisibleCards && itemWidth > 0
      ? Math.max(1, Math.floor((row.clientWidth + gap) / step))
      : scrollItems;
    const amount = cardsPerPage && itemWidth > 0 ? step * cardsPerPage : 640;

    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
    row.scrollBy({ left: dir === "left" ? -amount : amount, behavior });
  };

  const arrowTop = pageByVisibleCards ? "top-[var(--card-row-arrow-top,50%)]" : "top-[var(--card-row-arrow-top,38%)]";
  const buttonClass = `absolute z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/90 text-white opacity-0 transition-opacity duration-200 group-hover/carousel:opacity-100 focus-visible:opacity-100 ${arrowTop}`;

  return (
    <div className={`relative group/carousel ${className ?? ""}`}>
      {canScroll && <button type="button" aria-label="Scroll titles left" onPointerEnter={() => onScrollIntent?.("left")} onClick={() => scroll("left")} className={`${buttonClass} ${pageByVisibleCards ? "left-2" : "left-0 -translate-x-2 sm:-translate-x-5"}`}>
        <ChevronLeft />
      </button>}
      <div ref={scrollRef} onScroll={positionKey ? event => saveBrowsePosition(positionKey, event.currentTarget.scrollLeft) : undefined} className="flex gap-4 overflow-x-auto pb-2" style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}>
        {children}
      </div>
      {canScroll && <button type="button" aria-label="Scroll titles right" onPointerEnter={() => onScrollIntent?.("right")} onClick={() => scroll("right")} className={`${buttonClass} ${pageByVisibleCards ? "right-2" : "right-0 translate-x-2 sm:translate-x-5"}`}>
        <ChevronRight />
      </button>}
    </div>
  );
}
