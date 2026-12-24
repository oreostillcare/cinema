"use client";

import type { IframeSettings } from "../../lib/providers/types";
import { iframePermissions, strictIframeSettings } from "../../lib/providers/iframe";

export function IframeProfileFields({ settings, onChange }: { settings: IframeSettings; onChange: (value: IframeSettings) => void }) {
  return <fieldset className="space-y-3 rounded-xl border border-white/10 p-4">
    <legend className="px-1 text-sm font-semibold">Iframe Security Profile</legend>
    <label className="block text-sm text-zinc-300">Profile<select className="cinema-input mt-1" value={settings.iframeProfile} onChange={event => onChange(event.target.value === "compatibility" ? { ...strictIframeSettings, iframeProfile: "compatibility" } : { ...strictIframeSettings })}>
      <option value="strict">Strict (default)</option>
      <option value="compatibility">Compatibility (trusted provider)</option>
    </select></label>
    <p className="text-xs leading-relaxed text-zinc-400">Strict permits player scripts, media playback and fullscreen while isolating the iframe origin. Pop-ups, top-level navigation and downloads stay restricted in every profile.</p>
    {settings.iframeProfile === "compatibility" && <>
      <p className="rounded-lg border border-amber-500/25 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-200" role="status">Only enable permissions required by the trusted provider’s authorized embedding documentation. Saving this profile approves the selected permissions for this provider.</p>
      <div className="grid gap-3">
        {iframePermissions.map(permission => <label key={permission.token} className="flex items-start gap-3 rounded-lg border border-white/10 p-3 text-sm text-zinc-300">
          <input type="checkbox" className="mt-1" checked={settings.iframePermissions.includes(permission.token)} disabled={permission.token === "allow-storage-access-by-user-activation" && !settings.iframePermissions.includes("allow-same-origin")} onChange={event => {
            const next = event.target.checked ? [...settings.iframePermissions, permission.token] : settings.iframePermissions.filter(token => token !== permission.token && !(permission.token === "allow-same-origin" && token === "allow-storage-access-by-user-activation"));
            onChange({ ...settings, iframePermissions: next });
          }} />
          <span><span className="block font-medium text-white">{permission.label}</span><span className="mt-1 block text-xs leading-relaxed text-zinc-400">{permission.warning}</span></span>
        </label>)}
        <label className="flex items-start gap-3 rounded-lg border border-white/10 p-3 text-sm text-zinc-300">
          <input type="checkbox" className="mt-1" checked={settings.iframeSendOrigin} onChange={event => onChange({ ...settings, iframeSendOrigin: event.target.checked })} />
          <span><span className="block font-medium text-white">Send Cinema origin as referrer</span><span className="mt-1 block text-xs leading-relaxed text-zinc-400">Shares Cinema’s scheme, host and port with the provider. Use this when the official player requires an embedding site identifier.</span></span>
        </label>
      </div>
      <label className="block text-sm text-zinc-300">Embedding Documentation or Reason<textarea className="cinema-input mt-1" value={settings.iframeDocumentation ?? ""} onChange={event => onChange({ ...settings, iframeDocumentation: event.target.value })} required maxLength={1000} rows={3} placeholder="Documented embedding requirements…" /><span className="mt-1 block text-xs text-zinc-400">Record the required permissions and their reference. Keep account credentials out of this field.</span></label>
    </>}
  </fieldset>;
}
