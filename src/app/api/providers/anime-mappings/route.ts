import { providerHandler, readBody } from "@/lib/server/providers/http";
import { deleteAnimeMapping, listAnimeMappings, saveAnimeEpisodeMapping, saveAnimeReleaseMapping, saveAnimeTitleMapping } from "@/lib/server/providers/animeMappings";
import ServiceError from "@/lib/server/ServiceError";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = providerHandler(() => listAnimeMappings(), true);

async function mappingBody(request: Request) {
  const body = await readBody(request);
  if (!body || typeof body !== "object" || !("kind" in body) || (body.kind !== "title" && body.kind !== "episode" && body.kind !== "release") || !("mapping" in body)) throw ServiceError.validationFailed("Provide a title, episode or release mapping");
  return body as { kind: "title" | "episode" | "release"; mapping: unknown };
}

export const PUT = providerHandler(async request => {
  const { kind, mapping } = await mappingBody(request);
  if (kind === "release") return saveAnimeReleaseMapping(mapping);
  return kind === "title" ? saveAnimeTitleMapping(mapping) : saveAnimeEpisodeMapping(mapping);
}, true);

export const DELETE = providerHandler(async request => {
  const { kind, mapping } = await mappingBody(request);
  return deleteAnimeMapping(kind, mapping);
}, true);
