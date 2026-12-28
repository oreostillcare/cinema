import "server-only";
import { providerUrl } from "../../providers/templates";
import type { ProviderInput } from "../../providers/types";
import ServiceError from "../ServiceError";

function parseOriginList(raw: string | undefined) {
  const origins = new Set<string>();
  for (const entry of (raw ?? "").split(",")) {
    if (!entry.trim()) continue;
    try {
      const value = entry.trim();
      const url = providerUrl(value.includes("://") ? value : `https://${value}`);
      if (url.pathname === "/" && !url.search) origins.add(url.origin);
    } catch { /* An invalid configuration grants no access. */ }
  }
  return origins;
}

export function approvedOrigins() { return parseOriginList(process.env.CINEMA_PROVIDER_DOMAINS); }

export function isApprovedDownloadOrigin(url: string) {
  try {
    const origin = providerUrl(url).origin;
    return approvedOrigins().has(origin) && parseOriginList(process.env.CINEMA_DOWNLOAD_ORIGINS).has(origin);
  } catch { return false; }
}

export function isApprovedProvider(url: string) {
  try { return approvedOrigins().has(providerUrl(url).origin); }
  catch { return false; }
}

const normalizeHost = (host: string) => host.toLowerCase().replace(/\.$/, "");

export function cinemaHostnames(request: Request) {
  const hosts = new Set([normalizeHost(new URL(request.url).hostname)]);
  for (const value of [request.headers.get("host"), request.headers.get("x-forwarded-host")]) {
    for (const host of value?.split(",") ?? []) {
      try { hosts.add(normalizeHost(new URL(`https://${host.trim()}`).hostname)); }
      catch { /* Ignore malformed host headers. */ }
    }
  }
  return hosts;
}

export function isCinemaHost(url: string, request: Request) {
  return cinemaHostnames(request).has(normalizeHost(new URL(url).hostname));
}

export function approvedFrameOrigins(request: Request) {
  const hosts = cinemaHostnames(request);
  const origins = new Set(["https://www.youtube.com", "https://www.youtube-nocookie.com", ...approvedOrigins()]);
  return [...origins].filter(origin => !hosts.has(normalizeHost(new URL(origin).hostname)));
}

export function requireProviderOrigin(provider: ProviderInput, request?: Request, requireAllowlist = false) {
  if ((provider.enabled || requireAllowlist) && !isApprovedProvider(provider.baseUrl)) {
    throw ServiceError.forbidden("Add the authorized origin to CINEMA_PROVIDER_DOMAINS on the server before enabling, configuring compatibility, or previewing this source.");
  }
  if (provider.playbackMode === "embed" && request && isCinemaHost(provider.baseUrl, request)) {
    throw ServiceError.forbidden("Embedded providers must use a different hostname from Cinema.");
  }
}
