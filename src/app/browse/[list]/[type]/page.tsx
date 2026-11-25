import { notFound } from "next/navigation";
import { CatalogPage } from "@/components/screens/CatalogPage";
import { catalogLists, type CatalogList } from "@/lib/catalogLists";

export default async function Page({ params, searchParams }: {
  params: Promise<{ list: string; type: string }>;
  searchParams: Promise<{ genre?: string | string[] }>;
}) {
  const { list, type } = await params;
  if (!Object.prototype.hasOwnProperty.call(catalogLists, list) || (type !== "movie" && type !== "tv")) notFound();

  const { genre } = list === "genre" ? await searchParams : {};
  const genreId = typeof genre === "string" && /^\d+$/.test(genre) ? Number(genre) : undefined;
  return <CatalogPage key={`${list}:${type}`} list={list as CatalogList} type={type} genreId={genreId} />;
}
