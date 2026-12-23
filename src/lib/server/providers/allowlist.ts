import "server-only";
import { providerUrl } from "../../providers/templates";

export function approvedOrigins() {
  const origins = new Set<string>();
  for (const entry of (process.env.CINEMA_PROVIDER_DOMAINS ?? "").split(",")) {
    if (!entry.trim()) continue;
    try {
      const value = entry.trim();
      const url = providerUrl(value.includes("://") ? value : `https://${value}`);
      if (url.pathname === "/" && !url.search) origins.add(url.origin);
    } catch { /* An invalid configuration grants no access. */ }
  }
  return origins;
}

export function isApprovedProvider(url: string) {
  try { return approvedOrigins().has(providerUrl(url).origin); }
  catch { return false; }
}
