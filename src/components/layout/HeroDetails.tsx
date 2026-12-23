import { type ReactNode, useState } from "react";
import type { MediaRating } from "../../lib/ratings";
import { StarIcon } from "../ui/Icons";
import styles from "./HeroDetails.module.css";

export function HeroDetails({ title, logoUrl, year, type, duration, genres, overview, rating, children }: {
  title: string;
  logoUrl?: string | null;
  year?: string | null;
  type: "movie" | "tv";
  duration?: string;
  genres?: string[];
  overview?: string;
  rating?: { value: string; source: MediaRating["source"] } | null;
  children: ReactNode;
}) {
  const [brokenLogo, setBrokenLogo] = useState<string>();

  return (
    <div className={styles.details}>
      <h1 className={styles.title}>
        {logoUrl && logoUrl !== brokenLogo
          ? <img src={logoUrl} alt={title} width={500} height={180} onError={() => setBrokenLogo(logoUrl)} />
          : title}
      </h1>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-zinc-200 sm:gap-x-4 sm:text-sm">
        {rating && <span className="inline-flex items-center gap-1.5 font-semibold"><StarIcon source={rating.source} />{rating.value}</span>}
        {year && <span>{year}</span>}
        <span className="rounded border border-white/25 px-1.5 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wide">
          {type === "tv" ? "Series" : "Movie"}
        </span>
        {duration && <span>{duration}</span>}
        {genres?.slice(0, 2).map(genre => <span key={genre} className="hidden sm:inline">{genre}</span>)}
      </div>
      {overview && <p className={styles.overview}>{overview}</p>}
      {children}
    </div>
  );
}
