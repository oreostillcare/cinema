import { providerHandler } from "@/lib/server/providers/http";
import { validateAnimeIdentity } from "@/lib/server/providers/animeMappings";
import { animeSources } from "@/lib/server/providers/animeSources";

import ServiceError from "@/lib/server/ServiceError";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = providerHandler(request => {
  const { candidateId, candidateEpisode, ...identity } = Object.fromEntries(new URL(request.url).searchParams);
  const positive = (value: string | undefined) => value !== undefined && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value));
  if ((candidateId !== undefined && !positive(candidateId)) || (candidateEpisode !== undefined && (!candidateId || !positive(candidateEpisode)))) {
    throw ServiceError.validationFailed("Invalid anime release or episode choice.");
  }
  return animeSources(request, validateAnimeIdentity(identity), candidateId ? { anilistId: Number(candidateId), providerEpisode: candidateEpisode ? Number(candidateEpisode) : undefined } : undefined);
});
