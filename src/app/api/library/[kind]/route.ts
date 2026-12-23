import Joi from "joi";
import { routeHandler } from "@/lib/server/routeHandler";
import { listLibrary, removeLibrary, saveLibrary, type LibraryKind } from "@/lib/server/library";
import { requireSameOrigin } from "@/lib/server/requireSameOrigin";
import type { MediaType } from "@/api/tmdb";

const params = Joi.object({ kind: Joi.string().valid("favorite", "viewed", "history", "watchlist").required() });
const query = Joi.object({ type: Joi.string().valid("movie", "tv").required(), id: Joi.number().integer().positive().required() });
type Context = { params: Promise<{ kind: string }> };

export const GET = routeHandler({ params }, (p, _, user) => listLibrary(user.id, p.kind as LibraryKind));
export function PUT(request: Request, context: Context) {
  return routeHandler({ params, query }, (p, q, user) => {
    requireSameOrigin(request);
    return saveLibrary(user.id, p.kind as LibraryKind, q.type as MediaType, Number(q.id));
  })(request, context);
}
export function DELETE(request: Request, context: Context) {
  return routeHandler({ params, query }, (p, q, user) => {
    requireSameOrigin(request);
    return removeLibrary(user.id, p.kind as LibraryKind, q.type as MediaType, Number(q.id));
  })(request, context);
}
