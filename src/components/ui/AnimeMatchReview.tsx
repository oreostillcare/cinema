"use client";

import { useState, type FormEvent } from "react";
import { providerRequest } from "../../api/providers";
import type { AnimeIdentity, AnimeMatchCandidate, AnimeMatchReview, AnimeViewerChoice } from "../../lib/providers/anime";

function ConfirmCandidate({ candidate, identity, lastEpisode, absoluteStart, onConfirmed }: {
  candidate: AnimeMatchCandidate;
  identity: AnimeIdentity;
  lastEpisode: number;
  absoluteStart: number | null;
  onConfirmed: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sameNumber,setSameNumber] = useState(false);
  const [first,setFirst] = useState(candidate.range?.firstTmdbEpisode ?? identity.episode);
  const range = candidate.range && identity.episode >= candidate.range.firstTmdbEpisode && identity.episode <= candidate.range.lastTmdbEpisode ? candidate.range : null;

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await providerRequest("/anime-mappings", { method: "PUT", body: { kind: "release", mapping: {
        ...identity, anilistId: candidate.anilistId,
        firstTmdbEpisode: identity.type === "movie" ? 0 : Number(form.get("firstTmdbEpisode")),
        lastTmdbEpisode: identity.type === "movie" ? 0 : Number(form.get("lastTmdbEpisode")),
        firstProviderEpisode: identity.type === "movie" ? 1 : Number(form.get("firstProviderEpisode")),
        absoluteStart: form.get("absoluteStart") ? Number(form.get("absoluteStart")) : null,
      } } });
      await onConfirmed();
    } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }

  return <form className="mt-3 space-y-3" onSubmit={confirm}>
    {identity.type === "tv" && !range && <p className="text-xs text-zinc-400">Check the episode number in the authorized catalog first. Enter a verified range once to reuse it across episodes.</p>}
    {identity.type === "tv" && !range && <label className="flex gap-2 text-xs text-zinc-300"><input type="checkbox" checked={sameNumber} onChange={event=>setSameNumber(event.target.checked)}/>I verified that the first episode in the range uses the same number in both catalogs.</label>}
    {identity.type === "tv" && <fieldset className="grid gap-2 sm:grid-cols-3" disabled={busy}>
      <label className="text-xs">First TMDB episode<input className="cinema-input mt-1" inputMode="numeric" type="number" name="firstTmdbEpisode" min={1} max={identity.episode} value={first} onChange={event=>setFirst(Number(event.target.value))} required /></label>
      <label className="text-xs">Last TMDB episode<input className="cinema-input mt-1" inputMode="numeric" type="number" name="lastTmdbEpisode" min={identity.episode} max={lastEpisode} defaultValue={range?.lastTmdbEpisode ?? identity.episode} required /></label>
      <label className="text-xs">First AniList episode<input className="cinema-input mt-1" inputMode="numeric" type="number" key={sameNumber ? `same-${first}` : "manual"} name="firstProviderEpisode" min={1} max={candidate.episodeCount ?? undefined} defaultValue={range?.firstProviderEpisode ?? (sameNumber ? first : undefined)} required /></label>
      <label className="text-xs sm:col-span-3">Absolute episode at TMDB season start <span className="text-zinc-500">(optional)</span><input className="cinema-input mt-1 w-36" inputMode="numeric" type="number" name="absoluteStart" min={1} defaultValue={absoluteStart ?? undefined} /></label>
    </fieldset>}
    {error && <p className="text-xs text-rose-300" role="alert">{error}</p>}
    <button type="submit" className="cinema-secondary text-xs" disabled={busy}>Confirm AniList {candidate.anilistId}</button>
  </form>;
}

function ViewerCandidate({ candidate, identity, onChoose }: {
  candidate: AnimeMatchCandidate; identity: AnimeIdentity; onChoose: (choice: AnimeViewerChoice) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const range = candidate.range;
  const covered = !!range && identity.episode >= range.firstTmdbEpisode && identity.episode <= range.lastTmdbEpisode;
  if (!candidate.selectable || (range && !covered) || (!range && identity.type === "movie")) return null;
  async function choose(providerEpisode?: number) {
    setBusy(true);
    try { await onChoose({ anilistId: candidate.anilistId, providerEpisode }); }
    finally { setBusy(false); }
  }
  return covered ? <button type="button" className="cinema-secondary mt-2 text-xs" disabled={busy} onClick={() => void choose()}>Try this release</button> :
    expanded ? <form className="mt-3 space-y-2" onSubmit={event => { event.preventDefault(); const value = Number(new FormData(event.currentTarget).get("providerEpisode")); if (Number.isSafeInteger(value) && value > 0) void choose(value); }}>
      <label className="block text-xs text-zinc-300">Episode number in this release<input className="cinema-input mt-1" name="providerEpisode" inputMode="numeric" type="number" min={1} max={candidate.episodeCount ?? undefined} required /></label>
      <button type="submit" className="cinema-secondary text-xs" disabled={busy}>Try episode</button>
    </form> : <button type="button" className="cinema-secondary mt-2 text-xs" onClick={() => setExpanded(true)}>Choose episode</button>;
}

export function AnimeMatchReviewPanel({ review, identity, admin, onConfirmed, onChoose }: {
  review: AnimeMatchReview;
  identity: AnimeIdentity;
  admin: boolean;
  onConfirmed: () => Promise<void>;
  onChoose: (choice: AnimeViewerChoice) => Promise<void>;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  return <section className="w-full max-w-2xl space-y-2 rounded-xl border border-white/10 p-3 text-left text-sm" aria-label="AniList candidates">
    <h3 className="font-semibold">AniList candidates</h3>
    <p className="text-xs text-zinc-300">{review.reason}</p>
    <p className="text-xs text-zinc-400">Your release choice applies to this profile on this device, not to everyone.</p>
    <div className="rounded-lg bg-violet-400/10 p-3 text-xs text-zinc-300"><p className="font-medium text-violet-200">Requested TMDB release</p><p>{[review.tmdbTitle, review.tmdbSeriesPremiere && `Series: ${review.tmdbSeriesPremiere}`, review.tmdbPremiere && `Season/release: ${review.tmdbPremiere}`].filter(Boolean).join(" · ") || "Premiere date unavailable"}{identity.type === "tv" && ` · ${review.tmdbLastEpisode} listed episodes`}</p><p className="mt-1 text-zinc-400">Choose the matching release, not just the matching title. Older editions can have different episode numbering.</p></div>
    <ol className="list-decimal space-y-2 pl-5">{review.candidates.map(candidate => <li className="rounded-lg bg-white/5 p-3" key={candidate.anilistId}>
      <a className="font-medium underline" href={`https://anilist.co/anime/${candidate.anilistId}`} target="_blank" rel="noreferrer">{candidate.title}</a>
      <p className="mt-1 text-xs text-zinc-300">{[candidate.format, candidate.premiere, candidate.episodeCount ? `${candidate.episodeCount} episodes` : "Episode total unknown", `AniList ${candidate.anilistId}`, candidate.malId ? `MAL ${candidate.malId}` : null].filter(Boolean).join(" · ")}</p>
      {candidate.alternateTitles.length > 0 && <p className="mt-1 text-xs text-zinc-400">{candidate.alternateTitles.join(" · ")}</p>}
      <p className="mt-1 text-xs text-zinc-400">{candidate.evidence.join(" · ")}{identity.type === "tv" && candidate.range ? ` · TMDB E${candidate.range.firstTmdbEpisode}–${candidate.range.lastTmdbEpisode} starts at AniList E${candidate.range.firstProviderEpisode}` : ""}</p>
      <ViewerCandidate candidate={candidate} identity={identity} onChoose={onChoose} />
      {admin && (selected === candidate.anilistId ? <ConfirmCandidate candidate={candidate} identity={identity} lastEpisode={review.tmdbLastEpisode} absoluteStart={review.absoluteStart} onConfirmed={onConfirmed} /> : <button className="cinema-secondary mt-2 text-xs" type="button" aria-label={`Review AniList ${candidate.anilistId}`} onClick={() => setSelected(candidate.anilistId)}>Review match</button>)}
    </li>)}</ol>
  </section>;
}
