"use client";

import type { IframePlaybackSettings } from "../../lib/providers/types";
import { iframeMediaPermissions, iframeReferrerPolicy, iframeSandbox } from "../../lib/providers/iframe";
import { providerUrl } from "../../lib/providers/templates";

export function providerFrameError(url: string) {
  try {
    const target = providerUrl(url);
    if (typeof window !== "undefined" && target.hostname.replace(/\.$/, "") === window.location.hostname.replace(/\.$/, "")) {
      return "Embedded providers must use a different hostname from Cinema.";
    }
    return "";
  } catch { return "The provider's embed URL is invalid."; }
}

export function ProviderFrame({ url, title, settings, onLoad }: {
  url: string;
  title: string;
  settings: IframePlaybackSettings;
  onLoad?: () => void;
}) {
  const error = providerFrameError(url);
  if (error) return <div role="alert" className="grid h-full place-items-center p-4 text-center text-sm text-red-300">{error}</div>;
  const sandbox = iframeSandbox(settings);
  const referrerPolicy = iframeReferrerPolicy(settings);
  return <iframe key={`${url}:${sandbox}:${referrerPolicy}`} title={title} src={url} onLoad={onLoad} className="h-full w-full" data-iframe-profile={settings.iframeProfile} sandbox={sandbox} referrerPolicy={referrerPolicy} allow={iframeMediaPermissions} allowFullScreen />;
}
