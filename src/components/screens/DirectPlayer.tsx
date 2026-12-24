"use client";

import { useEffect, useRef, useState } from "react";
import type Hls from "hls.js";
import type { Provider, MediaType } from "@/lib/providers/types";
import { resolveTemplate } from "@/lib/providers/templates";
import { recordRecentlyPlayed } from "@/lib/recentlyPlayed";
import type { Progress } from "../rows/ContinueWatching";

type Props = { url: string; provider: Provider; type: MediaType; id: number; season: number; episode: number; preferences: { subtitleLanguage?: string; subtitleSize?: string; subtitleStyle?: string; audioPreference?: string; autoNext?: boolean }; subtitleUrls?: Partial<Record<"en" | "fil", string>>; next: () => void; hasNext: boolean };

function srtToVtt(text: string) {
  return `WEBVTT\n\n${text.replace(/^\uFEFF/, "").replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2")}`;
}

export default function DirectPlayer({ url, provider, type, id, season, episode, preferences, subtitleUrls, next, hasNext }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const hls = useRef<Hls | null>(null);
  const lastSave = useRef(0);
  const lastProgress = useRef<{ position: number; duration: number; watched: boolean } | null>(null);
  const recorded = useRef(false);
  const [started, setStarted] = useState(false);
  const [error, setError] = useState("");
  const [resume, setResume] = useState(0);
  const [resumeLoaded, setResumeLoaded] = useState(false);
  const [qualities, setQualities] = useState<{ label: string; index: number }[]>([]);
  const [audio, setAudio] = useState<{ label: string; index: number }[]>([]);
  const [quality, setQuality] = useState(-1);
  const [audioIndex, setAudioIndex] = useState(0);
  const [file, setFile] = useState("");
  const [delay, setDelay] = useState(0);
  const [subtitleError, setSubtitleError] = useState("");
  const cueOffsets = useRef(new WeakMap<TextTrackCue, [number, number]>());
  const safeSeason = type === "tv" ? season : 0;
  const safeEpisode = type === "tv" ? episode : 0;

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/progress", { signal: controller.signal }).then(r => r.json()).then(data => {
      const saved = (data.results as Progress[] | undefined)?.find(p => p.type === type && p.id === id && p.season === safeSeason && p.episode === safeEpisode && !p.watched);
      setResume(saved?.position ?? 0);
    }).catch(() => {}).finally(() => { if (!controller.signal.aborted) setResumeLoaded(true); });
    return () => controller.abort();
  }, [type, id, safeSeason, safeEpisode]);

  useEffect(() => {
    if (!started || !video.current) return;
    const element = video.current;
    let disposed = false;
    const timer = window.setTimeout(() => { if (element.readyState < 2) setError("The source is taking too long. Try another source or retry."); }, 18000);
    async function initialize() {
      const canPlayHls = !!element.canPlayType("application/vnd.apple.mpegurl");
      const preferNative = canPlayHls && navigator.vendor.includes("Apple");
      if (provider.playbackMode === "hls" && !preferNative) {
        const { default: Hls } = await import("hls.js");
        if (disposed) return;
        if (!Hls.isSupported()) {
          if (canPlayHls) { element.src = url; void element.play().catch(() => {}); }
          else setError("This browser cannot play HLS. Try another source.");
          return;
        }
        const player = new Hls({ maxBufferLength: 20, backBufferLength: 30, enableWorker: true });
        hls.current = player;
        player.on(Hls.Events.MANIFEST_PARSED, () => {
          setQualities(player.levels.map((level, index) => ({ label: level.height ? `${level.height}p` : `${Math.round(level.bitrate / 1000)} kbps`, index })));
          void element.play().catch(() => {});
        });
        player.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => {
          setAudio(player.audioTracks.map((track, index) => ({ label: track.name || track.lang || `Audio ${index + 1}`, index })));
          const wanted = preferences.audioPreference === "dub" ? /^(en|eng)/i : preferences.audioPreference === "sub" ? /^(ja|jpn)/i : null;
          const preferred = wanted ? player.audioTracks.findIndex(track => wanted.test(track.lang ?? "")) : -1;
          if (preferred >= 0) player.audioTrack = preferred;
          setAudioIndex(player.audioTrack);
        });
        player.on(Hls.Events.AUDIO_TRACK_SWITCHED, (_, data) => setAudioIndex(data.id));
        player.on(Hls.Events.ERROR, (_, data) => { if (data.fatal) { setError("The HLS source could not play. Choose another source or retry."); player.destroy(); hls.current = null; } });
        player.loadSource(url);
        player.attachMedia(element);
      } else {
        element.src = url;
        void element.play().catch(() => {});
      }
    }
    void initialize().catch(() => setError("Could not initialize this video source."));
    const ready = () => { window.clearTimeout(timer); setError(""); };
    element.addEventListener("canplay", ready);
    return () => { disposed = true; window.clearTimeout(timer); element.removeEventListener("canplay", ready); hls.current?.destroy(); hls.current = null; element.removeAttribute("src"); element.load(); };
  }, [started, url, provider.playbackMode, preferences.audioPreference]);

  useEffect(() => () => { if (file) URL.revokeObjectURL(file); }, [file]);
  useEffect(() => {
    const element = video.current;
    if (!element) return;
    const persist = () => {
      const snapshot = recorded.current && Number.isFinite(element.duration) && element.duration > 0 ? { position: Math.min(element.currentTime, element.duration), duration: element.duration, watched: element.ended } : lastProgress.current;
      if (!snapshot) return;
      void fetch("/api/progress", { method: "PUT", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type, id, season: safeSeason, episode: safeEpisode, ...snapshot }) }).catch(() => {});
    };
    window.addEventListener("pagehide", persist);
    return () => { window.removeEventListener("pagehide", persist); persist(); };
  }, [type, id, safeSeason, safeEpisode]);

  function save(watched = false, force = false) {
    const element = video.current;
    if (!element || !Number.isFinite(element.duration) || element.duration <= 0 || element.currentTime < 0 || !recorded.current) return;
    lastProgress.current = { position: Math.min(element.currentTime, element.duration), duration: element.duration, watched };
    if (!force && Date.now() - lastSave.current < 15000) return;
    lastSave.current = Date.now();
    void fetch("/api/progress", { method: "PUT", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type, id, season: safeSeason, episode: safeEpisode, ...lastProgress.current }) }).catch(() => {});
  }

  function applyDelay(value: number) {
    setDelay(value);
    if (!video.current) return;
    for (const track of Array.from(video.current.textTracks)) for (const cue of Array.from(track.cues ?? [])) {
      const original = cueOffsets.current.get(cue) ?? [cue.startTime, cue.endTime];
      cueOffsets.current.set(cue, original);
      cue.startTime = Math.max(0, original[0] + value);
      cue.endTime = Math.max(cue.startTime + 0.01, original[1] + value);
    }
  }

  function subtitle(language: string) {
    if (subtitleUrls !== undefined) return subtitleUrls[language as "en" | "fil"];
    const template = provider.subtitleTemplate;
    if (!template || (template.includes("{episode}") !== (type === "tv"))) return undefined;
    try { return resolveTemplate(template.replaceAll("{language}", language), type, { tmdbId: id, season: safeSeason, episode: safeEpisode }); }
    catch { return undefined; }
  }
  const hasExternalSubtitles = subtitleUrls !== undefined ? !!Object.keys(subtitleUrls).length : !!provider.subtitleTemplate;

  return <div className="flex h-full min-h-0 flex-col gap-3" onKeyDown={event => {
    if (event.target !== video.current || !video.current) return;
    const element = video.current;
    if (event.key.toLowerCase() === "f") { event.preventDefault(); if (document.fullscreenElement) void document.exitFullscreen?.(); else void element.requestFullscreen?.(); }
    if (event.key.toLowerCase() === "m") { event.preventDefault(); element.muted = !element.muted; }
  }}>
    <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-xl bg-black">
      <video ref={video} controls={started} playsInline preload="none" crossOrigin={hasExternalSubtitles ? "anonymous" : undefined} className={`max-h-full w-full object-contain subtitle-${preferences.subtitleSize ?? "medium"} subtitle-${preferences.subtitleStyle ?? "standard"}`} onLoadedMetadata={() => { if (video.current && resume > 0 && resume < video.current.duration - 10) video.current.currentTime = resume; }} onPlaying={() => { if (!recorded.current) { recorded.current = true; void recordRecentlyPlayed(type, id); } }} onTimeUpdate={() => save()} onPause={() => save(false, true)} onEnded={() => { save(true, true); if (preferences.autoNext && hasNext) next(); }} onError={() => { if (started && !hls.current) setError("This source could not play. Check its availability or try another source."); }}>
        {started && ["en", "fil"].map(language => { const src = subtitle(language); return src ? <track key={language} kind="subtitles" src={src} srcLang={language} label={language === "en" ? "English" : "Filipino"} default={preferences.subtitleLanguage === language && !file} onLoad={() => applyDelay(delay)} onError={() => setSubtitleError(`${language === "en" ? "English" : "Filipino"} subtitles are unavailable from this source.`)} /> : null; })}
        {file && <track key={file} kind="subtitles" src={file} srcLang="und" label="Uploaded subtitles" default onLoad={() => applyDelay(delay)} />}
      </video>
      {!started && <button type="button" disabled={!resumeLoaded} className="cinema-primary absolute" onClick={() => setStarted(true)}>{resume > 0 ? `Resume at ${Math.floor(resume / 60)}:${String(Math.floor(resume % 60)).padStart(2, "0")}` : "Start Playback"}</button>}
      {error && <div role="alert" className="absolute inset-0 grid place-content-center bg-black/90 p-6 text-center text-sm text-zinc-300"><p>{error}</p><button className="cinema-secondary mt-3" onClick={() => { setStarted(false); setError(""); }}>Retry</button></div>}
    </div>
    <div className="flex max-h-[32vh] shrink-0 flex-wrap items-end gap-3 overflow-y-auto text-xs text-zinc-400">
      {started && <label>Speed<select className="cinema-input mt-1" defaultValue="1" onChange={e => { if (video.current) video.current.playbackRate = Number(e.target.value); }}>{[0.5,0.75,1,1.25,1.5,2].map(rate => <option key={rate} value={rate}>{rate}×</option>)}</select></label>}
      {qualities.length > 1 && <label>Quality<select aria-label="Quality" className="cinema-input mt-1" value={quality} onChange={e => { const index = Number(e.target.value); setQuality(index); if (hls.current) hls.current.currentLevel = index; }}><option value={-1}>Auto</option>{qualities.map(q => <option key={q.index} value={q.index}>{q.label}</option>)}</select></label>}
      {audio.length > 1 && <label>Audio<select className="cinema-input mt-1" value={audioIndex} onChange={e => { if (hls.current) hls.current.audioTrack = Number(e.target.value); }}>{audio.map(track => <option key={track.index} value={track.index}>{track.label}</option>)}</select></label>}
      <label className="min-w-0">Subtitle File<input type="file" accept=".srt,.vtt" className="cinema-input mt-1 block max-w-56" onChange={async e => { const input = e.target.files?.[0]; if (!input) return; if (input.size > 2_000_000) { setSubtitleError("Choose a subtitle file smaller than 2 MB."); return; } try { const text = await input.text(); const content = input.name.toLowerCase().endsWith(".srt") ? srtToVtt(text) : text; if (!content.startsWith("WEBVTT")) throw new Error("Invalid subtitle file"); setFile(URL.createObjectURL(new Blob([content], { type: "text/vtt" }))); setSubtitleError(""); } catch { setSubtitleError("Could not read the subtitle file. Choose a valid SRT or WebVTT file."); } }} /></label>
      {subtitleError && <p role="alert" className="text-xs text-rose-300">{subtitleError}</p>}
      {(file || hasExternalSubtitles) && <label>Subtitle Delay (seconds)<input type="number" step="0.5" min="-30" max="30" value={delay} className="cinema-input mt-1 w-28" onChange={e => applyDelay(Math.max(-30, Math.min(30, Number(e.target.value))))} /></label>}
      {started && document.pictureInPictureEnabled && <button className="cinema-secondary" onClick={() => { if (video.current) void video.current.requestPictureInPicture().catch(() => {}); }}>Picture-in-Picture</button>}
    </div>
  </div>;
}
