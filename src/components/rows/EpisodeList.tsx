import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCrossSeasonEpisodeSearch } from "../../hooks/useCrossSeasonEpisodeSearch";
import { useSeasonEpisodes } from "../../hooks/useSeasonEpisodes";
import type { TmdbTvSeasonSummary } from "../../hooks/useTitleDetails";
import { playerHref } from "../../lib/playerNavigation";
import { PlayIcon, SearchIcon } from "../ui/Icons";
import { SeasonDropdown } from "../ui/SeasonDropdown";

export function EpisodeList({ tmdbId, seasons, initialSeason, posterUrl }: {
  tmdbId: number;
  seasons: TmdbTvSeasonSummary[];
  initialSeason: number;
  posterUrl: string | null;
}) {
  const searchParams = useSearchParams();
  const requestedSeason = Number(searchParams.get("season"));
  const seasonNumber = seasons.some(season => season.season_number === requestedSeason) ? requestedSeason : initialSeason;
  const requestedEpisode = Number(searchParams.get("episode"));
  const episodeNumber = seasonNumber === requestedSeason && Number.isSafeInteger(requestedEpisode) && requestedEpisode > 0
    ? requestedEpisode
    : null;
  const [episodeFilter, setEpisodeFilter] = useState("");
  const [watched, setWatched] = useState<Set<string>>(new Set());
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/progress", { signal: controller.signal }).then(r => r.json()).then(data => setWatched(new Set((data.results ?? []).filter((p: {type: string; id: number; watched: number}) => p.type === "tv" && p.id === tmdbId && p.watched).map((p: {season: number; episode: number}) => `${p.season}:${p.episode}`)))).catch(() => {});
    return () => controller.abort();
  }, [tmdbId]);
  const listRef = useRef<HTMLDivElement>(null);
  const selectedEpisodeRef = useRef<HTMLAnchorElement>(null);
  const { seasonData, loadingSeason, setSeasonCache, retrySeason } = useSeasonEpisodes(tmdbId, seasonNumber);
  const { episodes, isCrossSeason, searchingAll, searchFailed, retrySearch } = useCrossSeasonEpisodeSearch({
    tmdbId, seasonNumber, seasonData, episodeFilter, setSeasonCache,
  });
  const loading = isCrossSeason ? searchingAll : loadingSeason;
  const failed = isCrossSeason ? searchFailed : !!(seasonData && "__error" in seasonData);

  useLayoutEffect(() => {
    selectedEpisodeRef.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [episodeNumber, seasonNumber, isCrossSeason, loading, failed]);

  const resetScroll = () => {
    if (listRef.current) listRef.current.scrollTop = 0;
  };

  function updateSelection(season: number, episode?: number) {
    const url = new URL(window.location.href);
    url.searchParams.set("season", String(season));
    if (episode === undefined) url.searchParams.delete("episode");
    else url.searchParams.set("episode", String(episode));
    window.history.replaceState(null, "", url);
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-[#121214]">
      <div className="flex flex-wrap items-center gap-3 border-b border-white/10 px-3 py-3 sm:px-5">
        <SeasonDropdown seasons={seasons} value={seasonNumber} onChange={season => { updateSelection(season); resetScroll(); }} />
        <div className="relative min-w-40 flex-1 sm:max-w-xs">
          <SearchIcon size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            aria-label="Search all seasons"
            value={episodeFilter}
            onChange={event => { setEpisodeFilter(event.target.value); resetScroll(); }}
            placeholder="Search all seasons"
            className="min-h-10 w-full rounded-xl border border-white/10 bg-black/25 py-2 pr-3 pl-9 text-sm text-white placeholder-zinc-400 focus-visible:border-white/50 focus-visible:outline-none"
          />
        </div>
        {!loading && !failed && (
          <span className={`ml-auto text-xs text-zinc-400 ${isCrossSeason ? "" : "sr-only sm:not-sr-only"}`} role="status">
            {episodes.length} {isCrossSeason ? (episodes.length === 1 ? "match" : "matches") : (episodes.length === 1 ? "episode" : "episodes")}
          </span>
        )}
      </div>
      <div ref={listRef} className="max-h-[36rem] overflow-y-auto [scrollbar-color:#52525b_transparent] [scrollbar-width:thin]">
        {loading ? (
          <p className="flex min-h-28 items-center gap-3 p-5 text-sm text-zinc-300" role="status">
            <span className="h-4 w-4 rounded-full border-2 border-zinc-600 border-t-white motion-safe:animate-spin" aria-hidden="true" />
            {isCrossSeason ? "Searching all seasons…" : "Loading episodes…"}
          </p>
        ) : failed ? (
          <p className="min-h-24 p-5 text-sm text-red-200" role="alert">
            {isCrossSeason ? "Episode search is unavailable." : "Couldn’t load this season."}{" "}
            <button type="button" className="cursor-pointer font-semibold underline underline-offset-2" onClick={isCrossSeason ? retrySearch : retrySeason}>Retry</button>
          </p>
        ) : episodes.length === 0 ? (
          <p className="min-h-24 p-5 text-sm text-zinc-400">{isCrossSeason ? "No episodes match your search." : "No episodes are listed for this season."}</p>
        ) : (
          <ul className="divide-y divide-white/[0.07]">
            {episodes.map(episode => {
              const still = episode.still ?? posterUrl;
              const isSelected = !isCrossSeason && episode.episode === episodeNumber;
              return (
                <li key={`${episode.season}:${episode.id}`}>
                  <Link
                    scroll={false}
                    prefetch={false}
                    href={playerHref("tv", tmdbId, episode.season, episode.episode)}
                    onNavigate={() => { updateSelection(episode.season, episode.episode); setEpisodeFilter(""); }}
                    ref={isSelected ? selectedEpisodeRef : undefined}
                    aria-current={isSelected ? "true" : undefined}
                    className={`group flex items-center gap-3 px-3 py-3 transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white sm:gap-5 sm:px-5 ${isSelected ? "bg-white/10" : "hover:bg-white/[0.045] focus-visible:bg-white/[0.045]"}`}
                  >
                    <span className="relative aspect-video w-[28%] max-w-44 shrink-0 overflow-hidden rounded-lg bg-zinc-800 ring-1 ring-white/10">
                      {still && <img src={still} alt="" width={320} height={180} className={`h-full w-full object-cover ${episode.still ? "" : "object-top"}`} loading="lazy" decoding="async" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[0.6875rem] font-medium text-zinc-400 sm:text-xs">
                        <span>{isCrossSeason ? `S${episode.season} · ` : ""}Episode {episode.episode}</span>
                        {!!episode.runtime && <span>{episode.runtime} min</span>}
                        {watched.has(`${episode.season}:${episode.episode}`) && <span className="text-violet-300">Watched</span>}
                      </div>
                      <h3 className="mt-0.5 line-clamp-2 text-sm font-semibold text-white sm:text-base">
                        {episode.name || `Episode ${episode.episode}`}
                      </h3>
                      {episode.overview && <p className="mt-1 hidden max-w-3xl text-sm leading-relaxed text-zinc-400 sm:line-clamp-2">{episode.overview}</p>}
                    </div>
                    <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/15 bg-white/[0.07] text-white transition-colors group-hover:bg-white group-hover:text-black group-focus-visible:bg-white group-focus-visible:text-black sm:h-11 sm:w-11">
                      <PlayIcon size={20} />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
