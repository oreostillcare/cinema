"use client";
import { DEFAULT_PROFILE, avatarValid, profileIdValid, type CinemaProfile } from "./profiles";
const key = "cinema:active-profile:v1";
export function getActiveProfile(): CinemaProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const profile = JSON.parse(sessionStorage.getItem(key) ?? "null");
    return profile && profileIdValid(profile.id) && avatarValid(profile.avatar) && typeof profile.name === "string" ? profile : null;
  } catch { return null; }
}
export function selectProfile(profile: CinemaProfile) {
  sessionStorage.setItem(key,JSON.stringify(profile));
}
export function clearProfile() { try { sessionStorage.removeItem(key); } catch {} }
export function activityPrefix() {
  const id = getActiveProfile()?.id ?? DEFAULT_PROFILE;
  // The original profile keeps previous browser-local history and preferences.
  return id === DEFAULT_PROFILE ? "cinema:device:v1:" : "cinema:profile:v1:" + id + ":";
}
