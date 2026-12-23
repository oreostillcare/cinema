import { routeHandler } from "@/lib/server/routeHandler";
import { listLibrary } from "@/lib/server/library";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = routeHandler({}, (_, __, user) => listLibrary(user.id, "watchlist"));
