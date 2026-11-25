"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MediaType, SearchResult } from "../../api/tmdb";
import { useCatalogFeed } from "../../hooks/useCatalogFeed";
import { useGenres } from "../../hooks/useGenres";
import { hasSavedHomeBrowse } from "../../lib/browseState";
import { catalogHref, catalogLists, movieAndSeries, type CatalogList } from "../../lib/catalogLists";
import { BackButton } from "../ui/BackButton";
import { GenreDropdown } from "../ui/GenreDropdown";
import { LiveRating } from "../ui/LiveRating";
import { MediaTypeToggle } from "../ui/MediaTypeToggle";

const gridClass = "grid grid-cols-2 gap-x-3 gap-y-6 min-[520px]:grid-cols-3 sm:gap-x-4 sm:gap-y-8 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8";

function PosterGrid({ items }: { items: SearchResult[] }) {
  return (
    <ul className={gridClass}>
      {items.map(item => {
        const artwork = item.poster ?? item.backdrop;
        return (
          <li key={`${item.type}:${item.id}`} className="min-w-0">
            <Link href={`/title/${item.type}/${item.id}`} prefetch={false} className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
              <div className="aspect-[2/3] overflow-hidden rounded-xl border border-white/12 bg-zinc-900 transition-colors group-hover:border-white/35">
                {artwork ? (
                  <img
                    src={artwork}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.035]"
                  />
                ) : (
                  <div className="grid h-full place-items-center bg-linear-to-br from-zinc-800 to-zinc-900 p-3 text-center text-sm font-semibold text-zinc-300" aria-hidden="true">
                    {item.title}
                  </div>
                )}
              </div>
              <div className="mt-2 px-0.5">
                <div className="line-clamp-2 text-sm leading-snug font-semibold text-white sm:text-base" title={item.title}>{item.title}</div>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 text-xs text-zinc-400">
                  <span>{item.year}</span><LiveRating item={item} />
                </div>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function CatalogPage({ list, type, genreId }: { list: CatalogList; type: MediaType; genreId?: number }) {
  const router = useRouter();
  const isGenre = list === "genre";
  const { genres, failed, retry } = useGenres(isGenre ? type : undefined);
  const genre = genres?.find(item => item.id === genreId) ?? genres?.[0];

  function changeFilters(nextType: MediaType, nextGenreId?: number) {
    window.scrollTo({ top: 0, behavior: "instant" });
    router.replace(catalogHref(list, nextType, nextGenreId), { scroll: false });
  }

  return (
    <main className="relative min-h-svh bg-[#0a0a0a] text-white">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0a0a0a]/95 backdrop-blur-md">
        <BackButton onClick={() => hasSavedHomeBrowse() ? router.back() : router.replace("/")} />
        <div className="mx-auto grid min-h-[4.75rem] max-w-[1920px] items-center gap-x-4 gap-y-1 px-[var(--browse-gutter)] py-3 sm:flex sm:flex-wrap sm:justify-between sm:pl-[max(4.75rem,var(--browse-gutter))]">
          <h1 className="flex min-h-[3.25rem] items-center pl-[calc(4.75rem_-_var(--browse-gutter))] text-2xl leading-none font-bold tracking-tight sm:pl-0 sm:text-3xl">{catalogLists[list]}</h1>
          <div className="flex flex-wrap items-center gap-3">
            {isGenre && (
              <GenreDropdown genres={genres} value={genre} onChange={nextGenre => {
                if (nextGenre.id !== genre?.id) changeFilters(type, nextGenre.id);
              }} />
            )}
            <MediaTypeToggle
              value={type}
              options={movieAndSeries}
              onChange={nextType => {
                if (nextType !== type) changeFilters(nextType, genre?.id);
              }}
            />
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-[1920px] px-[var(--browse-gutter)] pt-6 pb-14 sm:pt-8">
        {!isGenre || genre ? (
          <CatalogGrid key={`${list}:${type}:${genre?.id ?? ""}`} list={list} type={type} genreId={genre?.id} />
        ) : failed ? (
          <div className="flex items-center gap-3 text-sm text-zinc-300" role="status">
            <p>Couldn’t load genres.</p>
            <button type="button" onClick={retry} className="font-semibold text-white underline">Retry</button>
          </div>
        ) : genres ? (
          <p className="text-sm text-zinc-400">No genres available.</p>
        ) : (
          <CatalogSkeleton />
        )}
      </div>
    </main>
  );
}

function CatalogSkeleton() {
  return (
    <div role="status" aria-label="Loading titles" className={`${gridClass} motion-safe:animate-pulse`}>
      {Array.from({ length: 12 }, (_, index) => (
        <div key={index} aria-hidden="true">
          <div className="aspect-[2/3] rounded-xl bg-white/[0.06]" />
          <div className="mt-3 h-3 w-3/4 rounded bg-white/10" />
        </div>
      ))}
    </div>
  );
}

function CatalogGrid({ list, type, genreId }: { list: CatalogList; type: MediaType; genreId?: number }) {
  const { items, nextPage, imdbCount, failed, loading, loadMore, sentinelRef } = useCatalogFeed(list, type, genreId);
  const mainItems = imdbCount ? items.slice(0, imdbCount) : items;
  const tmdbContinuation = imdbCount ? items.slice(imdbCount) : [];
  const initialLoad = nextPage === undefined && !failed;

  return (
    <>
      {initialLoad && <CatalogSkeleton />}
      {mainItems.length > 0 && (
        <section aria-label={imdbCount ? "IMDb ranking" : catalogLists[list]}>
          {imdbCount > 0 && <h2 className="mb-4 text-sm font-semibold text-zinc-300">IMDb ranking</h2>}
          <PosterGrid items={mainItems} />
        </section>
      )}
      {tmdbContinuation.length > 0 && (
        <section className="mt-9 border-t border-white/10 pt-5" aria-labelledby="tmdb-continuation">
          <h2 id="tmdb-continuation" className="mb-4 text-xl font-semibold tracking-tight">More top-rated on TMDB</h2>
          <PosterGrid items={tmdbContinuation} />
        </section>
      )}
      <div ref={sentinelRef} className="mt-8 flex flex-col items-center gap-3 text-sm" aria-live="polite">
        {failed && <p className="text-zinc-300">Couldn’t load titles.</p>}
        {!initialLoad && nextPage !== null && (
          <button
            type="button"
            onClick={() => void loadMore()}
            disabled={loading}
            className="min-h-10 rounded-lg border border-white/15 px-5 font-semibold text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white disabled:opacity-65"
          >
            {failed ? "Retry" : loading ? "Loading more…" : "Load more"}
          </button>
        )}
        {nextPage === null && <p className="text-zinc-400">{items.length ? "You’ve reached the end." : "No titles available."}</p>}
      </div>
    </>
  );
}
