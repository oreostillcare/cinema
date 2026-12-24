"use client";

import type { ProviderInput } from "../../lib/providers/types";

type Fields = Pick<ProviderInput, "animeIdType" | "animeNumbering" | "animeTemplate" | "animeDubTemplate" | "animeSubtitleTemplate">;

export function AnimeProviderFields({ form, onChange }: { form: ProviderInput; onChange: (update: Partial<Fields>) => void }) {
  const active = !!(form.animeTemplate || form.animeDubTemplate);
  return <fieldset className="space-y-3 rounded-xl border border-white/10 p-4">
    <legend className="px-1 text-sm font-semibold">Dedicated Anime Source</legend>
    <p className="text-xs leading-relaxed text-zinc-400">A provider can have anime templates independently of movie and television templates. Use only documented, authorized player or direct media URLs.</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block text-sm text-zinc-300">Anime Identifier<select className="cinema-input mt-1" value={form.animeIdType} onChange={event => onChange({ animeIdType: event.target.value as Fields["animeIdType"] })}><option value="tmdb">TMDB</option><option value="anilist">AniList</option><option value="mal">MyAnimeList</option><option value="provider">Provider-specific episode ID</option></select></label>
      <label className="block text-sm text-zinc-300">Episode Numbering<select className="cinema-input mt-1" value={form.animeNumbering} onChange={event => onChange({ animeNumbering: event.target.value as Fields["animeNumbering"] })}><option value="season">Within the season or catalog entry</option><option value="absolute">Absolute episode across the series</option></select></label>
    </div>
    <p className="text-xs text-zinc-400">Use {"{animeId}"} for the selected identifier system and {"{episode}"} for the mapped episode. {form.animeNumbering === "absolute" ? "Absolute numbering counts from the first episode of the series." : form.animeIdType === "tmdb" ? "Include {season} for the mapped season." : "Include {season} if the documented URL uses a separate season number."} Provider-specific templates can use just {"{animeId}"} for an individually mapped episode.</p>
    <label className="block text-sm text-zinc-300">Subbed / Original Anime Template<input className="cinema-input mt-1 font-mono text-xs" value={form.animeTemplate ?? ""} onChange={event => onChange({ animeTemplate: event.target.value || null })} placeholder="https://provider.example/anime/{animeId}/{season}/{episode}…" autoComplete="off" /></label>
    <label className="block text-sm text-zinc-300">Dubbed Anime Template<input className="cinema-input mt-1 font-mono text-xs" value={form.animeDubTemplate ?? ""} onChange={event => onChange({ animeDubTemplate: event.target.value || null })} placeholder="https://provider.example/dub/{animeId}/{season}/{episode}…" autoComplete="off" /></label>
    {active && form.playbackMode !== "embed" && <label className="block text-sm text-zinc-300">Anime WebVTT Subtitle Template<input className="cinema-input mt-1 font-mono text-xs" value={form.animeSubtitleTemplate ?? ""} onChange={event => onChange({ animeSubtitleTemplate: event.target.value || null })} placeholder="https://provider.example/captions/{animeId}/{episode}/{language}.vtt…" autoComplete="off" /><span className="mt-1 block text-xs text-zinc-400">Use the mapped anime identifier and episode together with {"{language}"} (en or fil).</span></label>}
    {active && <p className="text-xs text-amber-200">For AniList and MyAnimeList, enter a verified title/season mapping before playback. Absolute numbering needs an explicit absolute start or per-episode mapping. Provider-specific identifiers require an episode mapping.</p>}
  </fieldset>;
}
