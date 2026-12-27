"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { recommendationsTmdb, type SearchResult } from "../../api/tmdb";
import { localLibrary } from "../../lib/browserActivity";
import { Navbar } from "../layout/Navbar";
import { HeroSection } from "../layout/HeroSection";
import { PosterCarousel } from "../rows/PosterCarousel";
import { WatchlistRow } from "../rows/WatchlistRow";
import { AnimeSchedule } from "../rows/AnimeSchedule";
import { BrowseFilters } from "../rows/BrowseFilters";
import { ContinueWatching } from "../rows/ContinueWatching";
import { Attribution } from "../layout/Attribution";
import { playerHref } from "../../lib/playerNavigation";
import { useBrowseScroll } from "../../hooks/useBrowseScroll";
import { rememberHomeBrowse } from "../../lib/browseState";

const SearchOverlay = dynamic(() => import("../ui/SearchOverlay").then(module => module.SearchOverlay), { ssr: false });
const rows = [
  { key: "trendingMovies", title: "Trending Movies", href: "/browse/trending/movie" },
  { key: "popularMovies", title: "Popular Movies", href: "/discover/movies" },
  { key: "trendingSeries", title: "Trending TV Series", href: "/browse/trending/tv" },
  { key: "recent", title: "Recently Released", href: "/discover/recent" },
  { key: "anime", title: "Popular Anime", href: "/discover/anime" },
  { key: "korean", title: "Korean Dramas", href: "/discover/kdrama" },
  { key: "asian", title: "Asian Dramas", href: "/discover/asian" },
  { key: "topRated", title: "Top Rated", href: "/browse/top-rated/movie" },
];
type Feed = { collections: Record<string, SearchResult[]>; unavailable: boolean };
let homeCache: Feed | null = null;

export default function HomePage() {
  const router = useRouter();
  const pageRef = useBrowseScroll();
  const [feed, setFeed] = useState<Feed | null>(homeCache);
  const [recommended,setRecommended] = useState<SearchResult[]>([]);
  useEffect(()=>{
    const seed=localLibrary("history")[0];
    if (!seed) return;
    let active=true;
    recommendationsTmdb(seed.type,seed.id).then(data=>{if(active)setRecommended(data.results.slice(0,16));}).catch(()=>{});
    return ()=>{active=false;};
  },[]);
  const [failed, setFailed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    fetch("/api/home", { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error("Unable to load catalog");
      return response.json() as Promise<Feed>;
    }).then(data => {
      if (!cancelled) { homeCache = data; setFeed(data); setFailed(data.unavailable); }
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; controller.abort(); };
  }, [attempt]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setSearchOpen(true); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  function open(item: SearchResult) {
    rememberHomeBrowse();
    setSearchOpen(false);
    router.push(`/title/${item.type}/${item.id}`, { scroll: false });
  }
  const collections = feed?.collections ?? {};
  const featured = collections.featured ?? [];
  return <main ref={pageRef} className="home-page min-h-screen overflow-x-hidden bg-[#0a0a0a] text-white [--home-gutter:var(--browse-gutter)]">
    <Navbar onSearchOpen={() => setSearchOpen(true)} />
    {searchOpen && <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} onOpenTitle={open} />}
    {featured.length ? <HeroSection items={featured} onPlay={item => router.push(playerHref(item.type, item.id), { scroll: false })} onDetails={open} rotationSuspended={searchOpen} /> :
      <section className="relative flex min-h-[50svh] flex-col justify-end bg-[radial-gradient(ellipse_at_75%_25%,#292842,#0a0a0a_70%)] px-[var(--browse-gutter)] pb-10 pt-28">
        <h1 className="max-w-xl text-3xl font-semibold tracking-tight sm:text-5xl">Your next great watch.</h1>
        {failed || feed ? <div className="mt-5 max-w-lg rounded-xl border border-white/15 bg-black/30 p-4 text-sm text-zinc-300" role="status"><p>{failed ? "Metadata is unavailable. Check the TMDB API key and server connection." : "Featured titles are unavailable. Browse other collections below."}</p><button className="cinema-secondary mt-3" onClick={() => { setFailed(false); setAttempt(value => value + 1); }}>Retry Catalog</button></div> :
        <div className="mt-6 h-12 max-w-sm rounded-lg bg-white/10 motion-safe:animate-pulse" role="status" aria-label="Loading featured content" />}
      </section>}
    <div className="mx-auto max-w-[1920px]">
      <BrowseFilters />
      <ContinueWatching />
      <WatchlistRow onOpen={open} />
      <AnimeSchedule />
      <PosterCarousel title="Recommended for You" items={recommended} onOpen={open} positionKey="home:recommended" />
      {rows.map(row => <PosterCarousel key={row.key} title={row.title} items={(collections[row.key] ?? []).slice(0, 16)} loading={!feed && !failed} onOpen={open} positionKey={`home:${row.key}`} rightContent={<Link href={row.href} className="text-xs font-medium text-zinc-400 hover:text-violet-300">See all ›</Link>} />)}
      <div className="px-[var(--browse-gutter)] py-5"><Link href="/browse/genre/movie" className="cinema-secondary">Browse by Genre</Link></div>
      <Attribution />
    </div>
  </main>;
}
