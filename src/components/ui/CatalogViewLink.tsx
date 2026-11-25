import Link from "next/link";
import type { MediaType } from "../../api/tmdb";
import { rememberHomeBrowse } from "../../lib/browseState";
import { catalogHref, catalogLists, type CatalogList } from "../../lib/catalogLists";

export function CatalogViewLink({ list, type, genreId, label = "View All" }: {
  list: CatalogList;
  type: MediaType;
  genreId?: number;
  label?: string;
}) {
  return (
    <Link
      href={catalogHref(list, type, genreId)}
      prefetch={false}
      onNavigate={rememberHomeBrowse}
      aria-label={`${label} ${catalogLists[list]}`}
      className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-1 text-sm font-semibold whitespace-nowrap text-zinc-300 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-white"
    >
      {label}
      <span className="text-base" aria-hidden="true">›</span>
    </Link>
  );
}
