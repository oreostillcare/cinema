import { routeHandler } from "@/lib/server/routeHandler";
import * as service from "@/lib/server/tmdbService";
import { tmdbListQuerySchema, tmdbTypeParamsSchema } from "@/lib/server/validation/tmdbRoutes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = routeHandler({ params: tmdbTypeParamsSchema, query: tmdbListQuerySchema }, ({ type }, { page }) =>
  service.getTopRated(type as "movie" | "tv", page === undefined ? undefined : Number(page)));
