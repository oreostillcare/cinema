import PlayerPage from "@/components/screens/PlayerPage";
import { notFound, redirect } from "next/navigation";

export default async function Page({ params }: PageProps<"/play/[type]/[id]">) {
  const { type, id } = await params;
  const tmdbId = Number(id);
  if (!Number.isSafeInteger(tmdbId) || tmdbId < 1) notFound();
  if (type === "tv") redirect(`/play/tv/${tmdbId}/1/1`);
  if (type !== "movie") notFound();
  return <PlayerPage key={`movie:${tmdbId}`} type="movie" id={tmdbId} season={0} episode={0} />;
}
