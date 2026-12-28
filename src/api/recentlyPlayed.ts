import type { MediaType } from "./tmdb";
import { localLibrary, saveLocalTitle } from "../lib/browserActivity";
export const listRecentlyPlayed = async () => localLibrary("history");
export const recordRecentlyPlayed = (type: MediaType,id: number) => saveLocalTitle("history",type,id);
