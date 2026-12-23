import type { MediaType } from "@/api/tmdb";
import { routeHandler } from "@/lib/server/routeHandler";
import { requireSameOrigin } from "@/lib/server/requireSameOrigin";
import { tmdbRecommendationsParamsSchema } from "@/lib/server/validation/tmdbRoutes";
import { removeLibrary, saveLibrary } from "@/lib/server/library";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ type: string; tmdbId: string }> };

export function PUT(request: Request, context: Context) {
  return routeHandler({ params: tmdbRecommendationsParamsSchema }, (params, _, user) => {
    requireSameOrigin(request);
    return saveLibrary(user.id, "watchlist", params.type as MediaType, Number(params.tmdbId));
  })(request, context);
}

export function DELETE(request: Request, context: Context) {
  return routeHandler({ params: tmdbRecommendationsParamsSchema }, (params, _, user) => {
    requireSameOrigin(request);
    return removeLibrary(user.id, "watchlist", params.type as MediaType, Number(params.tmdbId));
  })(request, context);
}
