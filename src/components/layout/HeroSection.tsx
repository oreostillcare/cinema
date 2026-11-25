import { useEffect, useRef, useState } from "react";
import { type SearchResult, getTitleImages } from "../../api/tmdb";
import { getTvDetails } from "../../api/details";
import { useLiveRating } from "../../hooks/useLiveRating";
import { useSlideshow } from "../../hooks/useSlideshow";
import { InfoIcon, PlayIcon } from "../ui/Icons";
import { HeroDetails } from "./HeroDetails";
import heroDetails from "./HeroDetails.module.css";
import styles from "./HeroSection.module.css";

function titleKey(item: SearchResult) {
  return `${item.type}:${item.id}`;
}

export function HeroSection({ items, onPlay, onDetails, rotationSuspended = false }: {
  items: SearchResult[];
  onPlay: (item: SearchResult) => void;
  onDetails: (item: SearchResult) => void;
  rotationSuspended?: boolean;
}) {
  const top10 = items.slice(0, 10);
  const [logos, setLogos] = useState<Record<string, string | null>>({});
  const [seasonCounts, setSeasonCounts] = useState<Record<string, number | null>>({});
  const [detailsFocused, setDetailsFocused] = useState(false);
  const requestedTitles = useRef(new Set<string>());
  const railRef = useRef<HTMLDivElement>(null);
  const { activeIdx, prevIdx, goTo } = useSlideshow(top10.length, detailsFocused || rotationSuspended);
  const active = top10[activeIdx];
  const next = top10[(activeIdx + 1) % top10.length];
  const previous = prevIdx === null ? null : top10[prevIdx];
  const rating = useLiveRating(active?.type, active?.id, active ?? {});

  useEffect(() => {
    for (const item of [active, next]) {
      if (!item) continue;
      const key = titleKey(item);
      if (requestedTitles.current.has(key)) continue;
      requestedTitles.current.add(key);

      getTitleImages(item.type, item.id)
        .then(({ logoUrl }) => setLogos(loaded => ({ ...loaded, [key]: logoUrl })))
        .catch(() => {});

      if (item.type === "tv") {
        getTvDetails(item.id)
          .then(details => setSeasonCounts(loaded => ({ ...loaded, [key]: details.number_of_seasons ?? null })))
          .catch(() => {});
      }
    }
  }, [active, next]);

  useEffect(() => {
    const rail = railRef.current;
    const poster = rail?.children[activeIdx];
    if (!rail || !(poster instanceof HTMLElement)) return;

    const posterEnd = poster.offsetLeft + poster.offsetWidth;
    if (poster.offsetLeft < rail.scrollLeft) {
      rail.scrollTo({ left: poster.offsetLeft });
    } else if (posterEnd > rail.scrollLeft + rail.clientWidth) {
      rail.scrollTo({ left: posterEnd - rail.clientWidth });
    }
  }, [activeIdx]);

  if (!active) return null;

  const key = titleKey(active);
  const logoUrl = logos[key];
  const seasonCount = seasonCounts[key];
  const previousArt = previous?.backdrop ?? previous?.poster;
  const artwork = active.backdrop ?? active.poster;

  return (
    <section className={styles.hero} aria-labelledby="home-top-ten">
      <div className={styles.artwork} aria-hidden="true">
        {previousArt && <img src={previousArt} alt="" className={previous?.backdrop ? undefined : styles.portraitBackdrop} />}
        {artwork && (
          <img
            key={key}
            src={artwork}
            alt=""
            className={`${previousArt ? styles.incoming : ""} ${active.backdrop ? "" : styles.portraitBackdrop}`}
            fetchPriority={activeIdx === 0 ? "high" : "auto"}
          />
        )}
      </div>

      <div className={`${heroDetails.shell} ${styles.content}`}>
        <div
          className={styles.details}
          key={key}
          onFocusCapture={event => setDetailsFocused(event.target.matches(":focus-visible"))}
          onBlurCapture={event => {
            if (!event.currentTarget.contains(event.relatedTarget)) setDetailsFocused(false);
          }}
        >
          <HeroDetails
            title={active.title}
            logoUrl={logoUrl}
            year={active.year}
            type={active.type}
            duration={seasonCount ? `${seasonCount} season${seasonCount === 1 ? "" : "s"}` : undefined}
            genres={active.genres}
            overview={active.overview}
            rating={rating.value !== null && rating.value >= 1 ? { value: rating.value.toFixed(1), source: rating.source } : null}
          >
            <div className={heroDetails.actions}>
              <button type="button" onClick={() => onPlay(active)} className={`${heroDetails.action} bg-white text-black hover:bg-zinc-200`}>
                <PlayIcon size={19} /> Play
              </button>
              <button type="button" onClick={() => onDetails(active)} className={`${heroDetails.action} border border-white/25 bg-white/10 text-white hover:bg-white/20`}>
                <InfoIcon /> Details
              </button>
            </div>
          </HeroDetails>
        </div>

        <div className={styles.picker}>
          <h2 id="home-top-ten" className="border-l-2 border-[#e50914] pl-2.5 text-sm font-bold sm:text-base">Top 10 Today</h2>
          <div className={styles.rail} ref={railRef} role="group" aria-label="Featured titles">
            {top10.map((item, index) => (
              <button
                key={titleKey(item)}
                type="button"
                className={styles.thumbnail}
                aria-current={activeIdx === index ? "true" : undefined}
                aria-label={`${index + 1}. ${item.title}`}
                title={item.title}
                onClick={() => goTo(index)}
              >
                <span className={styles.poster}>
                  {(item.poster ?? item.backdrop) && <img src={item.poster ?? item.backdrop ?? undefined} alt="" decoding="async" />}
                  <span className={styles.rank} aria-hidden="true">{index + 1}</span>
                </span>
                <span className={styles.caption}>{item.title}</span>
              </button>
            ))}
          </div>
        </div>
        {top10.length > 1 && (
          <div className={styles.pagination} role="group" aria-label="Slideshow navigation">
            {top10.map((item, index) => (
              <button
                key={titleKey(item)}
                type="button"
                className={styles.dot}
                aria-current={activeIdx === index ? "true" : undefined}
                aria-label={`Show ${index + 1}. ${item.title}`}
                onClick={() => goTo(index)}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
