"use client";

import type { MediaType, SearchResult } from "../api/tmdb";
import { getMovieDetails, getTvDetails } from "../api/details";
import { activityPrefix } from "./activeProfile";

export type LibraryKind = "watchlist" | "favorite" | "history" | "viewed";
export type Progress = { type: MediaType; id: number; season: number; episode: number; position: number; duration: number; watched: number; mode: "direct" | "embed"; updatedAt: number };
export const preferenceDefaults = { subtitleLanguage: "off", subtitleSize: "medium", subtitleStyle: "standard", audioPreference: "original", autoNext: false, providerMovie: "", providerTv: "", providerAnime: "", heroPreviews: true };
export type LocalPreferences = typeof preferenceDefaults;
const eventName = "cinema-device-activity";
const memory = new Map<string, string>();
let memoryOnly = false;

function read<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = memoryOnly ? memory.get(activityPrefix() + key) : localStorage.getItem(activityPrefix() + key);
    return raw ? JSON.parse(raw) as T : fallback;
  } catch {
    try { return JSON.parse(memory.get(activityPrefix() + key) ?? "null") ?? fallback; } catch { return fallback; }
  }
}
function write(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  const raw = JSON.stringify(value);
  memory.set(activityPrefix() + key, raw);
  try { if (!memoryOnly) localStorage.setItem(activityPrefix() + key, raw); } catch { memoryOnly = true; }
  window.dispatchEvent(new Event(eventName));
}
export function subscribeActivity(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const storage = (event: StorageEvent) => { if (!event.key || event.key.startsWith(activityPrefix())) callback(); };
  window.addEventListener(eventName, callback); window.addEventListener("storage", storage);
  return () => { window.removeEventListener(eventName, callback); window.removeEventListener("storage", storage); };
}
export function localLibrary(kind: LibraryKind): SearchResult[] {
  const items = read<unknown>(kind, []);
  return Array.isArray(items) ? items.filter(item => item && ["movie","tv"].includes(item.type) && Number.isSafeInteger(item.id) && typeof item.title === "string") : [];
}
const keyOf = (type: MediaType,id: number) => `${type}:${id}`;
export function setLocalTitle(kind: LibraryKind, title: SearchResult, saved = true) {
  const items = localLibrary(kind).filter(item => keyOf(item.type,item.id) !== keyOf(title.type,title.id));
  const next = (saved ? [title, ...items] : items).slice(0,150);
  write(kind,next); return next;
}
export function removeLocalTitle(kind: LibraryKind,type: MediaType,id: number) {
  const next = localLibrary(kind).filter(item => keyOf(item.type,item.id) !== keyOf(type,id)); write(kind,next); return next;
}
export function localTitle(type: MediaType,id: number,details: {title?: string; name?: string; overview?: string; backdrop_path?: string | null; poster_path?: string | null; release_date?: string; first_air_date?: string; genres?: {name: string}[]; vote_average?: number} | null): SearchResult {
  const img = (path?: string | null,size = "w500") => path?.startsWith("/") ? `https://image.tmdb.org/t/p/${size}${path}` : null;
  return {type,id,title:details?.title || details?.name || `Title ${id}`,year:(details?.release_date || details?.first_air_date || "").slice(0,4) || null,poster:img(details?.poster_path),backdrop:img(details?.backdrop_path,"w780"),overview:(details?.overview ?? "").slice(0,600),vote_average:details?.vote_average ?? null,genres:(details?.genres ?? []).map(g=>g.name)};
}
export async function saveLocalTitle(kind: LibraryKind,type: MediaType,id: number) {
  const existing = (["watchlist","favorite","history","viewed"] as const).flatMap(localLibrary).find(item => item.type === type && item.id === id);
  const title = existing ?? localTitle(type,id,await (type === "movie" ? getMovieDetails(id) : getTvDetails(id)));
  return setLocalTitle(kind,title);
}
export function localProgress(): Progress[] {
  const rows = read<unknown>("progress",[]);
  return Array.isArray(rows) ? rows.filter(row=>row && ["movie","tv"].includes(row.type) && Number.isSafeInteger(row.id) && Number.isSafeInteger(row.season) && Number.isSafeInteger(row.episode) && Number.isFinite(row.position) && Number.isFinite(row.duration)) : [];
}
const progressKey = (p: Pick<Progress,"type"|"id"|"season"|"episode">) => `${p.type}:${p.id}:${p.season}:${p.episode}`;
export function saveLocalProgress(input: Omit<Progress,"updatedAt"|"watched"> & {watched: boolean | number}) {
  if (!Number.isFinite(input.duration) || !Number.isFinite(input.position) || input.duration < 0 || input.position < 0) return;
  const items = localProgress();
  const previous = items.find(item=>progressKey(item)===progressKey(input));
  const position = input.duration > 0 ? Math.min(input.position,input.duration) : previous?.position ?? 0;
  const duration = input.duration || previous?.duration || 0;
  const next: Progress = {...input,position,duration,watched:Number(!!input.watched || !!previous?.watched),updatedAt:Date.now()};
  write("progress",[next,...items.filter(item=>progressKey(item)!==progressKey(input))].slice(0,300));
}
export function rememberPlayback(title: SearchResult, season: number, episode: number, mode: Progress["mode"]) {
  setLocalTitle("history",title);
  const identity = {type:title.type,id:title.id,season:title.type === "tv" ? season : 0,episode:title.type === "tv" ? episode : 0};
  const old = localProgress().find(item=>progressKey(item)===progressKey(identity));
  saveLocalProgress({...identity,mode,position:old?.position ?? 0,duration:old?.duration ?? 0,watched:old?.watched ?? 0});
}
export function localPreferences(): LocalPreferences { return {...preferenceDefaults,...read<Partial<LocalPreferences>>("preferences",{}),providerMovie:"",providerTv:"",providerAnime:""}; }
export function saveLocalPreferences(patch: Partial<LocalPreferences>) { const prefs={...localPreferences(),...patch}; write("preferences",prefs); return prefs; }
