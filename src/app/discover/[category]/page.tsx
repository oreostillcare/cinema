import { Suspense } from "react";
import { notFound } from "next/navigation";
import { categories, type Category } from "@/lib/discovery";
import { AiringPage } from "@/components/screens/AiringPage";
import { DiscoveryPage } from "@/components/screens/DiscoveryPage";

export default async function Page({ params }: { params: Promise<{ category: string }> }) {
  const { category } = await params;
  if (!Object.hasOwn(categories, category)) notFound();
  if(category==="airing")return <AiringPage/>;
  return <Suspense fallback={<main className="cinema-content" role="status">Loading catalog…</main>}><DiscoveryPage category={category as Category} /></Suspense>;
}
