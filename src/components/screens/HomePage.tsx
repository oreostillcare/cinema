"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { popularTmdb, trendingTmdb, topRatedTmdb, type MediaType, type SearchResult, type TopRatedResponse } from "../../api/tmdb";
import { Navbar } from "../layout/Navbar";
import { SearchOverlay } from "../ui/SearchOverlay";
import { HeroSection } from "../layout/HeroSection";
import { PosterCarousel } from "../rows/PosterCarousel";
import { MediaTypeToggle } from "../ui/MediaTypeToggle";
import { CatalogViewLink } from "../ui/CatalogViewLink";
import { GenreRow } from "../rows/GenreRow";
import { WatchlistRow } from "../rows/WatchlistRow";
import { RecentlyPlayedRow } from "../rows/RecentlyPlayedRow";
import { IntroLoader } from "../ui/IntroLoader";
import { ProviderSettings } from "../ui/ProviderSettings";
import { playerHref } from "../../lib/playerNavigation";
import { useBrowseState } from "../../hooks/useBrowseState";
import { useBrowseScroll } from "../../hooks/useBrowseScroll";
import { rememberHomeBrowse, updateBrowseSelection } from "../../lib/browseState";
import { movieAndSeries, type CatalogList } from "../../lib/catalogLists";

const homeCache = {
  main: null as SearchResult[] | null,
  trending: new Map<MediaType, SearchResult[]>(),
  popular: new Map<MediaType, SearchResult[]>(),
  topRated: new Map<MediaType, TopRatedResponse>(),
};

function ListControls({ list, type, onChange }: { list: CatalogList; type: MediaType; onChange: (type: MediaType) => void }) {
  return (
    <div className="flex items-center gap-3 sm:gap-4">
      <MediaTypeToggle value={type} options={movieAndSeries} onChange={onChange} />
      <CatalogViewLink list={list} type={type} />
    </div>
  );
}

export default function HomePage() {
  const router = useRouter();
  const { trendingType, popularType, topRatedType } = useBrowseState();
  const pageRef = useBrowseScroll();
  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [mainItems, setMainItems] = useState<SearchResult[]>(() => homeCache.main ?? []);
  const [mainLoading, setMainLoading] = useState(() => homeCache.main === null);

  const [trending, setTrending] = useState(() => ({
    type: trendingType, items: homeCache.trending.get(trendingType),
  }));
  const trendingItems = trending.type === trendingType ? trending.items : homeCache.trending.get(trendingType);
  const [popular, setPopular] = useState(() => ({
    type: popularType, items: homeCache.popular.get(popularType),
  }));
  const popularItems = popular.type === popularType ? popular.items : homeCache.popular.get(popularType);
  const [rated, setRated] = useState(() => ({
    type: topRatedType, data: homeCache.topRated.get(topRatedType),
  }));
  const topRated = rated.type === topRatedType ? rated.data : homeCache.topRated.get(topRatedType);

  useEffect(() => { document.title = "Streaming"; }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    let cancelled = false;
    trendingTmdb("all", "day")
      .then((data) => {
        const items = data.results ?? [];
        homeCache.main = items;
        if (!cancelled) setMainItems(items);
      })
      .catch(() => {
        if (!cancelled && homeCache.main === null) setMainItems([]);
      })
      .finally(() => { if (!cancelled) setMainLoading(false); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    topRatedTmdb(topRatedType)
      .then(d => {
        homeCache.topRated.set(topRatedType, d);
        if (!cancelled) setRated({ type: topRatedType, data: d });
      })
      .catch(() => {
        if (!cancelled) setRated({ type: topRatedType, data: homeCache.topRated.get(topRatedType) ?? { results: [], nextPage: null, rankingSource: "tmdb" } });
      });
    return () => { cancelled = true; };
  }, [topRatedType]);

  useEffect(() => {
    let cancelled = false;
    trendingTmdb(trendingType, "day")
      .then((data) => {
        const items = data.results ?? [];
        homeCache.trending.set(trendingType, items);
        if (!cancelled) setTrending({ type: trendingType, items });
      })
      .catch(() => {
        if (!cancelled) setTrending({ type: trendingType, items: homeCache.trending.get(trendingType) ?? [] });
      });
    return () => { cancelled = true; };
  }, [trendingType]);

  useEffect(() => {
    let cancelled = false;
    popularTmdb(popularType)
      .then(({ results }) => {
        if (cancelled) return;
        homeCache.popular.set(popularType, results);
        setPopular({ type: popularType, items: results });
      })
      .catch(() => {
        if (!cancelled) setPopular({ type: popularType, items: homeCache.popular.get(popularType) ?? [] });
      });
    return () => { cancelled = true; };
  }, [popularType]);

  const openTitle = (item: SearchResult) => {
    rememberHomeBrowse();
    router.push(`/title/${item.type}/${item.id}`, { scroll: false });
  };

  return (
    <div ref={pageRef} className="home-page min-h-screen overflow-x-hidden bg-[#0a0a0a] text-white [--home-gutter:var(--browse-gutter)]">
      <IntroLoader loading={mainLoading} />
      <Navbar onSearchOpen={() => setSearchOpen(true)} onSettingsOpen={() => setSettingsOpen(true)} />
      {settingsOpen && <ProviderSettings onClose={() => setSettingsOpen(false)} />}
      <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} onOpenTitle={openTitle} />
      {mainLoading ? (
        <div className="min-h-svh w-full bg-[#0a0a0a]" />
      ) : mainItems.length > 0 ? (
        <HeroSection
          items={mainItems}
          onPlay={(item) => router.push(playerHref(item.type, item.id, window.location.pathname + window.location.search + window.location.hash), { scroll: false })}
          onDetails={openTitle}
          rotationSuspended={searchOpen || settingsOpen}
        />
      ) : null}

      <div className="mx-auto max-w-[1920px]">
        <PosterCarousel
          title={<>Trending <span className="text-zinc-400 font-normal">Today</span></>}
          items={trendingItems ?? []}
          loading={!trendingItems}
          onOpen={openTitle}
          positionKey={`home:trending:${trendingType}`}
          cardVariant="cinematic"
          rightContent={
            <ListControls
              list="trending"
              type={trendingType}
              onChange={(trendingType) => updateBrowseSelection({ trendingType })}
            />
          }
        />

        <PosterCarousel
          title="Popular"
          items={popularItems ?? []}
          loading={!popularItems}
          onOpen={openTitle}
          positionKey={`home:popular:${popularType}`}
          cardVariant="cinematic"
          rightContent={
            <ListControls
              list="popular"
              type={popularType}
              onChange={(popularType) => updateBrowseSelection({ popularType })}
            />
          }
        />

        <PosterCarousel
          title="Top Rated"
          items={topRated?.results ?? []}
          loading={!topRated}
          onOpen={openTitle}
          positionKey={`home:top-rated:${topRatedType}`}
          cardVariant="cinematic"
          rightContent={
            <ListControls
              list="top-rated"
              type={topRatedType}
              onChange={(topRatedType) => updateBrowseSelection({ topRatedType })}
            />
          }
        />

        <RecentlyPlayedRow onOpen={openTitle} />
        <WatchlistRow onOpen={openTitle} />
        <GenreRow onOpen={openTitle} />
      </div>

      <div className="h-16" />
    </div>
  );
}
