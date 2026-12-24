import PlayerPage from "@/components/screens/PlayerPage";
import { notFound } from "next/navigation";

export default async function Page({ params }: PageProps<"/play/[type]/[id]/[season]/[episode]">) {
  const { type, id, season, episode } = await params;
  const [tmdbId, seasonNumber, episodeNumber] = [Number(id), Number(season), Number(episode)];
  if (type !== "tv" || ![tmdbId, seasonNumber, episodeNumber].every(value => Number.isSafeInteger(value) && value > 0)) notFound();
  return <PlayerPage key={`tv:${tmdbId}:${seasonNumber}:${episodeNumber}`} type="tv" id={tmdbId} season={seasonNumber} episode={episodeNumber} />;
}
