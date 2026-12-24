import { providerHandler, readBody } from "@/lib/server/providers/http";
import { requireProviderOrigin } from "@/lib/server/providers/allowlist";
import { validateProvider } from "@/lib/server/providers/validation";
import { resolveTemplate } from "@/lib/providers/templates";
import ServiceError from "@/lib/server/ServiceError";
import { providers } from "@/lib/server/providers/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = providerHandler(async request => {
  const body = await readBody(request);
  if (!body || typeof body !== "object" || !("provider" in body) || !("type" in body) || (body.type !== "movie" && body.type !== "tv")) {
    throw ServiceError.validationFailed("Provide an embed source and a movie or TV preview type");
  }
  const provider = validateProvider(body.provider);
  if (provider.playbackMode !== "embed") throw ServiceError.validationFailed("Preview is available for HTTPS embeds only");
  if (provider.iframeRefusal || providers().list().some(saved => saved.baseUrl === provider.baseUrl && saved.iframeRefusal)) throw ServiceError.conflict("This provider is marked incompatible with embedding. Save any verified change to its status before previewing it.");
  requireProviderOrigin(provider, request, true);
  const template = body.type === "movie" ? provider.movieTemplate : provider.tvTemplate;
  if (!template) throw ServiceError.validationFailed("Provide a template for the preview type");
  return { url: resolveTemplate(template, body.type, { tmdbId: body.type === "movie" ? 155 : 1399, season: 1, episode: 1 }), iframeProfile: provider.iframeProfile, iframePermissions: provider.iframePermissions, iframeSendOrigin: provider.iframeSendOrigin };
}, true);
