import type { IframePermission, IframePlaybackSettings, IframeSettings } from "./types";

// Only these optional tokens may relax the sandbox. Other permissions remain
// restricted, including pop-ups, top-level navigation and downloads.
export const iframePermissions: ReadonlyArray<{ token: IframePermission; label: string; warning: string }> = [
  { token: "allow-same-origin", label: "Provider origin and storage", warning: "Preserves the external provider’s origin for localStorage and origin-based requests. Browser storage rules and the provider’s CORS policy still apply." },
  { token: "allow-forms", label: "In-frame forms", warning: "Allows form submission inside the embedded player, such as a documented sign-in form." },
  { token: "allow-presentation", label: "Presentation API", warning: "Allows the provider to request a presentation session on a compatible display." },
  { token: "allow-storage-access-by-user-activation", label: "User-initiated storage access", warning: "Lets the provider request third-party cookie access under browser privacy rules after user interaction. Requires Provider origin and storage." },
];

export const strictIframeSettings: IframeSettings = {
  iframeProfile: "strict",
  iframePermissions: [],
  iframeSendOrigin: false,
  iframeDocumentation: null,
};

export const iframeMediaPermissions = "autoplay; fullscreen; picture-in-picture";

export function iframeReferrerPolicy(settings: IframePlaybackSettings) {
  return settings.iframeProfile === "compatibility" && settings.iframeSendOrigin ? "strict-origin" : "no-referrer";
}

export function iframeSandbox(settings: Pick<IframeSettings, "iframeProfile" | "iframePermissions">) {
  if (settings.iframeProfile !== "compatibility" || !Array.isArray(settings.iframePermissions)) return "allow-scripts";
  const selected = new Set(settings.iframePermissions);
  if (!selected.has("allow-same-origin")) selected.delete("allow-storage-access-by-user-activation");
  return ["allow-scripts", ...iframePermissions.filter(permission => selected.has(permission.token)).map(permission => permission.token)].join(" ");
}
