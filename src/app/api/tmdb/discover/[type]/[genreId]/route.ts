import { routeHandler } from "@/lib/server/routeHandler";
import * as service from "@/lib/server/tmdbService";
import { tmdbDiscoverParamsSchema, tmdbListQuerySchema } from "@/lib/server/validation/tmdbRoutes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = routeHandler({ params: tmdbDiscoverParamsSchema, query: tmdbListQuerySchema }, ({ type, genreId }, { page }) =>
  service.discoverByGenre(type as "movie" | "tv", Number(genreId), Number(page ?? 1)));
