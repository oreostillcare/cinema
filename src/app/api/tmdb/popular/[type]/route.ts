import { routeHandler } from "@/lib/server/routeHandler";
import { getPopular } from "@/lib/server/tmdbService";
import { tmdbListQuerySchema, tmdbTypeParamsSchema } from "@/lib/server/validation/tmdbRoutes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = routeHandler({ params: tmdbTypeParamsSchema, query: tmdbListQuerySchema }, ({ type }, { page }) =>
  getPopular(type as "movie" | "tv", Number(page ?? 1)));
