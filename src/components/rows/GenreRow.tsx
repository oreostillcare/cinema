import { useEffect, useState } from "react";
import { type SearchResult, discoverByGenreTmdb } from "../../api/tmdb";
import { useGenres } from "../../hooks/useGenres";
import { CatalogViewLink } from "../ui/CatalogViewLink";
import { GenreDropdown } from "../ui/GenreDropdown";
import { MediaTypeToggle } from "../ui/MediaTypeToggle";
import { PosterCarousel } from "./PosterCarousel";
import { useBrowseState } from "../../hooks/useBrowseState";
import { getBrowseSelection, updateBrowseSelection } from "../../lib/browseState";
import { movieAndSeries } from "../../lib/catalogLists";

const discoveryCache = new Map<string, SearchResult[]>();

export function GenreRow({ onOpen }: { onOpen: (item: SearchResult) => void }) {
  const { genreType: mediaType, genre } = useBrowseState();
  const { genres } = useGenres(mediaType);
  const activeGenre = genres?.find(g => g.id === genre?.id) ?? null;
  const discoveryKey = `${mediaType}:${activeGenre?.id ?? "none"}`;
  const [discovery, setDiscovery] = useState(() => ({ key: discoveryKey, items: discoveryCache.get(discoveryKey) }));
  const items = discovery.key === discoveryKey ? discovery.items : discoveryCache.get(discoveryKey);

  useEffect(() => {
    if (!genres) return;
    const previous = getBrowseSelection().genre;
    const match = genres.find(g => g.id === previous?.id) ?? (previous
      ? genres.find(g =>
          g.name.toLowerCase().includes(previous.name.toLowerCase().split(" ")[0]) ||
          previous.name.toLowerCase().includes(g.name.toLowerCase().split(" ")[0])
        ) : null);
    const next = match ?? genres[0] ?? null;
    if (next?.id !== previous?.id || next?.name !== previous?.name) updateBrowseSelection({ genre: next });
  }, [genres]);

  useEffect(() => {
    if (!activeGenre) return;
    let cancelled = false;
    discoverByGenreTmdb(mediaType, activeGenre.id)
      .then(d => {
        const items = d.results ?? [];
        discoveryCache.set(discoveryKey, items);
        if (!cancelled) setDiscovery({ key: discoveryKey, items });
      })
      .catch(() => {
        if (!cancelled) setDiscovery({ key: discoveryKey, items: discoveryCache.get(discoveryKey) ?? [] });
      });
    return () => { cancelled = true; };
  }, [activeGenre, mediaType, discoveryKey]);

  return (
    <PosterCarousel
      title="Browse by genre"
      items={items ?? []}
      loading={!items}
      onOpen={onOpen}
      positionKey={`home:genre:${discoveryKey}`}
      cardVariant="backdrop"
      scrollItems={4}
      rightContent={
        <div className="flex items-center gap-3 sm:gap-4">
          <MediaTypeToggle
            value={mediaType}
            options={movieAndSeries}
            onChange={(genreType) => updateBrowseSelection({ genreType })}
          />
          <CatalogViewLink list="genre" type={mediaType} genreId={activeGenre?.id} label="View All" />
        </div>
      }
    >
      <div className="mb-5">
        <GenreDropdown genres={genres} value={activeGenre} onChange={genre => updateBrowseSelection({ genre })} />
      </div>
    </PosterCarousel>
  );
}
