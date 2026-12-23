"use client";

import { type ReactNode, Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCollection } from "../../hooks/useCollection";
import { useRecommendations } from "../../hooks/useRecommendations";
import { type TmdbMovie, useTitleDetails } from "../../hooks/useTitleDetails";
import { useTitleMeta } from "../../hooks/useTitleMeta";
import { useWatchlist } from "../../hooks/useWatchlist";
import { playerHref } from "../../lib/playerNavigation";
import { refreshWatchlist, setWatchlistSaved } from "../../lib/watchlist";
import { ActorCard } from "../cards/ActorCard";
import { HeroDetails } from "../layout/HeroDetails";
import heroDetails from "../layout/HeroDetails.module.css";
import { EpisodeList } from "../rows/EpisodeList";
import { RelatedTitlesRow } from "../rows/RelatedTitlesRow";
import { BackButton } from "../ui/BackButton";
import { CheckIcon, ChevronDown, PlayIcon, PlusIcon } from "../ui/Icons";
import { TrailerModal } from "../ui/TrailerModal";
import styles from "./TitlePage.module.css";

const LEAD_CAST_COUNT = 6;
const primaryAction = `${heroDetails.action} bg-[#a5a0ff] text-[#101020] hover:bg-[#c1bdff]`;
const secondaryAction = `${heroDetails.action} border border-white/25 bg-white/10 text-white hover:bg-white/20`;

function SectionHeading({ id, children, action }: { id: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 sm:mb-5">
      <h2 id={id} className="text-lg leading-tight font-semibold tracking-tight sm:text-2xl">{children}</h2>
      {action}
    </div>
  );
}

export default function TitlePage() {
  const { type, id } = useParams<Record<string, string>>();
  return <TitleDetails key={`${type}:${id}`} type={type} tmdbId={Number(id)} />;
}

function TitleDetails({ type, tmdbId }: { type: string; tmdbId: number }) {
  const router = useRouter();
  const watchlist = useWatchlist();
  const isSaved = watchlist.items.some(item => item.type === type && item.id === tmdbId);
  const watchlistPending = watchlist.pending.includes(`${type}:${tmdbId}`);
  const [castExpanded, setCastExpanded] = useState(false);
  const [showTrailer, setShowTrailer] = useState(false);
  const [favorite, setFavorite] = useState(false);
  const [favoriteError, setFavoriteError] = useState("");
  const [favoriteBusy, setFavoriteBusy] = useState(false);

  const { data, loading, isError, isTv, isMovie, title, year, overview, genres, backdropUrl, posterUrl, seasonOptions, initialSeasonNumber } =
    useTitleDetails(tmdbId, type);
  const { runtime, numberOfSeasons, rating, ratingSource, trailer, trailerModalUrl, fullCast, crew, logoUrl } =
    useTitleMeta(data, isMovie, isTv, tmdbId, type);
  const collectionSummary = isMovie && data && !isError ? (data as TmdbMovie).belongs_to_collection : null;
  const collection = useCollection(collectionSummary?.id);
  const recommendations = useRecommendations(tmdbId, type);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/library/favorite", { signal: controller.signal }).then(r => r.json()).then(data => setFavorite((data.results ?? []).some((item: { type: string; id: number }) => item.type === type && item.id === tmdbId))).catch(() => {});
    if (data && !isError) void fetch(`/api/library/viewed?type=${type}&id=${tmdbId}`, { method: "PUT", signal: controller.signal }).catch(() => {});
    return () => controller.abort();
  }, [type, tmdbId, data, isError]);

  async function toggleFavorite() {
    setFavoriteBusy(true); setFavoriteError("");
    try {
      const response = await fetch(`/api/library/favorite?type=${type}&id=${tmdbId}`, { method: favorite ? "DELETE" : "PUT" });
      if (!response.ok) throw new Error("Could not update favorites.");
      setFavorite(!favorite);
    } catch (error) { setFavoriteError((error as Error).message); } finally { setFavoriteBusy(false); }
  }

  useEffect(() => {
    document.title = loading ? "Loading…" : title ? (year ? `${title} (${year})` : title) : "";
    return () => { document.title = ""; };
  }, [loading, title, year]);

  useEffect(() => {
    if (!showTrailer) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setShowTrailer(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showTrailer]);

  if (loading || !data) {
    return (
      <main className="flex min-h-svh items-center justify-center bg-[#0a0a0a]">
        <div className="flex items-center gap-3 text-sm text-zinc-400" role="status">
          <span className="h-4 w-4 rounded-full border-2 border-zinc-600 border-t-white motion-safe:animate-spin" aria-hidden="true" />
          Loading…
        </div>
      </main>
    );
  }

  if (isError) {
    return (
      <main className="grid min-h-svh place-items-center bg-[#0a0a0a] px-4 text-center">
        <div>
          <p className="mb-4 text-sm text-red-400">Failed to load title.</p>
          <Link scroll={false} prefetch={false} href="/" className="text-sm text-zinc-300 underline hover:text-white">← Back to home</Link>
        </div>
      </main>
    );
  }

  const mediaType = isTv ? "tv" : "movie";
  let duration: string | undefined;
  if (isMovie && runtime) duration = `${runtime} min`;
  if (isTv && numberOfSeasons) duration = `${numberOfSeasons} season${numberOfSeasons === 1 ? "" : "s"}`;

  const artwork = backdropUrl ?? posterUrl;
  const cast = castExpanded ? fullCast : fullCast.slice(0, LEAD_CAST_COUNT);
  const visibleCollection = collection && collection.parts.length > 1 ? collection : null;
  const excludedTitles = new Set(visibleCollection?.parts.map(item => `${item.type}:${item.id}`));
  excludedTitles.add(`${mediaType}:${tmdbId}`);
  const relatedTitles = recommendations.filter(item => !excludedTitles.has(`${item.type}:${item.id}`)).slice(0, 18);

  function jumpToEpisodes() {
    const episodes = document.getElementById("episodes");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    episodes?.focus({ preventScroll: true });
    episodes?.scrollIntoView({ behavior: reducedMotion ? "instant" : "smooth", block: "start" });
  }

  return (
    <main className="min-h-svh bg-[#0a0a0a] text-white">
      <header className={styles.hero}>
        <div className={styles.artwork} aria-hidden="true">
          {artwork && (
            <img
              src={artwork}
              alt=""
              width={1280}
              height={720}
              className={backdropUrl ? undefined : styles.posterBackdrop}
              fetchPriority="high"
            />
          )}
        </div>
        <BackButton onClick={() => router.back()} />
        <div className={`${heroDetails.shell} ${styles.heroContent}`}>
          <HeroDetails
            title={title}
            logoUrl={logoUrl}
            year={year}
            type={mediaType}
            duration={duration}
            genres={genres}
            overview={overview}
            rating={rating ? { value: rating, source: ratingSource } : null}
          >
            <div className={heroDetails.actions}>
              {isTv ? (
                <button type="button" onClick={jumpToEpisodes} className={primaryAction}><ChevronDown size={15} /> Episodes</button>
              ) : (
                <Link scroll={false} prefetch={false} href={playerHref("movie", tmdbId)} className={primaryAction}>
                  <PlayIcon size={19} /> Play
                </Link>
              )}
              {trailerModalUrl && (
                <button type="button" onClick={() => setShowTrailer(true)} className={secondaryAction}><PlayIcon size={16} /> Trailer</button>
              )}
              <button
                type="button"
                onClick={() => void setWatchlistSaved(mediaType, tmdbId, !isSaved)}
                disabled={watchlist.loading || watchlistPending}
                aria-label={isSaved ? "Remove from watchlist" : "Add to watchlist"}
                aria-pressed={isSaved}
                className={`${secondaryAction} disabled:cursor-wait disabled:opacity-50`}
              >
                {watchlistPending ? <span aria-hidden="true" className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white motion-safe:animate-spin" /> : isSaved ? <CheckIcon /> : <PlusIcon />}
                {isSaved ? "Saved" : "Watchlist"}
              </button>
              <button type="button" aria-pressed={favorite} disabled={favoriteBusy} onClick={() => void toggleFavorite()} className={secondaryAction}>{favorite ? "♥ Favorited" : "♡ Favorite"}</button>
            </div>
            {favoriteError && <p role="alert" className="mt-2 text-xs text-red-300">{favoriteError}</p>}
            {watchlist.error && <p role="alert" className="mt-3 text-xs text-red-300">{watchlist.error} <button type="button" onClick={() => void refreshWatchlist()} className="underline hover:text-white">Retry</button></p>}
          </HeroDetails>
        </div>
      </header>

      <div className={`${heroDetails.shell} ${styles.sections}`}>
        {isTv && (
          <section id="episodes" aria-labelledby="episodes-heading" tabIndex={-1} className="scroll-mt-6 focus:outline-none">
            <SectionHeading id="episodes-heading">Episodes</SectionHeading>
            <Suspense>
              <EpisodeList tmdbId={tmdbId} seasons={seasonOptions} initialSeason={initialSeasonNumber ?? 1} posterUrl={posterUrl} />
            </Suspense>
          </section>
        )}
        {visibleCollection && (
          <section aria-labelledby="collection-heading">
            <SectionHeading id="collection-heading">{visibleCollection.name}</SectionHeading>
            <RelatedTitlesRow items={visibleCollection.parts} currentMovie={tmdbId} />
          </section>
        )}
        {cast.length > 0 && (
          <section aria-labelledby="cast-heading">
            <SectionHeading
              id="cast-heading"
              action={fullCast.length > LEAD_CAST_COUNT && (
                <button
                  type="button"
                  aria-expanded={castExpanded}
                  aria-controls="title-cast-list"
                  onClick={() => setCastExpanded(open => !open)}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-semibold text-zinc-300 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
                >
                  {castExpanded ? "Show less" : "View full cast"}
                  <span className={castExpanded ? "rotate-180" : ""} aria-hidden="true"><ChevronDown size={13} /></span>
                </button>
              )}
            >Cast</SectionHeading>
            <ul id="title-cast-list" className={castExpanded ? styles.fullCast : styles.leadCast}>
              {cast.map(actor => <li key={`${actor.id}:${actor.character ?? ""}`}><ActorCard actor={actor} /></li>)}
            </ul>
          </section>
        )}
        {crew.length > 0 && <section aria-labelledby="crew-heading"><SectionHeading id="crew-heading">Crew</SectionHeading><ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{crew.map(person => <li key={`${person.id}:${person.job}`}><Link className="block rounded-lg bg-white/5 px-4 py-3 hover:bg-white/10" href={`/actor/${person.id}`} prefetch={false}><span className="block text-sm font-medium">{person.name}</span><span className="text-xs text-zinc-400">{person.job}</span></Link></li>)}</ul></section>}
        {relatedTitles.length > 0 && (
          <section aria-labelledby="related-heading">
            <SectionHeading id="related-heading">More Like This</SectionHeading>
            <RelatedTitlesRow items={relatedTitles} />
          </section>
        )}
      </div>
      {showTrailer && trailerModalUrl && <TrailerModal url={trailerModalUrl} name={trailer?.name} onClose={() => setShowTrailer(false)} />}
    </main>
  );
}
