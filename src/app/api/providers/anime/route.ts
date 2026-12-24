import { providerHandler } from "@/lib/server/providers/http";
import { validateAnimeIdentity } from "@/lib/server/providers/animeMappings";
import { animeSources } from "@/lib/server/providers/animeSources";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = providerHandler(request => animeSources(request, validateAnimeIdentity(Object.fromEntries(new URL(request.url).searchParams))));
