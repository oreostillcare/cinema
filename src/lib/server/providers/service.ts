import "server-only";
import { getDatabase } from "../db/connection";
import { ProviderRepository } from "./repository";
import { resolveTemplate, selectProvider } from "../../providers/templates";
import type { MediaType, Provider } from "../../providers/types";
import ServiceError from "../ServiceError";
import { isApprovedProvider, isCinemaHost, isApprovedDownloadOrigin } from "./allowlist";

export const providers = (request?: Request) => new ProviderRepository(getDatabase(), request);
export const enabledProviders = (request?: Request) => providers().list().filter(p => p.enabled && !p.iframeRefusal && isApprovedProvider(p.baseUrl) && !(request && p.playbackMode === "embed" && isCinemaHost(p.baseUrl, request)));
// Publish the capability only for enabled, explicitly authorized direct video sources.
export function publicProvider(provider: Provider): Provider {
  return { ...provider, iframeDocumentation: null, downloadEnabled: provider.enabled && !provider.iframeRefusal &&
    provider.playbackMode === "video" && isApprovedDownloadOrigin(provider.baseUrl) };
}
export function resolveStream(type: MediaType, tmdbId: number, season?: number, episode?: number, providerId?: string) {
  if (providerId && providers().list().some(provider => provider.id === providerId && provider.iframeRefusal)) throw ServiceError.conflict("This provider has been marked incompatible with embedding.");
  const list = enabledProviders();
  const provider = selectProvider(list, type, providerId);
  if (!provider) throw ServiceError.notFound(`No enabled ${type === "movie" ? "movie" : "TV"} providers. Add a source in the homepage settings.`);
  const template = (type === "movie" ? provider.movieTemplate : provider.tvTemplate)!;
  try { return { url: resolveTemplate(template, type, { tmdbId, season, episode }), providerId: provider.id, playbackMode: provider.playbackMode, iframeProfile: provider.iframeProfile, iframePermissions: provider.iframePermissions, iframeSendOrigin: provider.iframeSendOrigin }; }
  catch (error) { throw ServiceError.validationFailed((error as Error).message); }
}
