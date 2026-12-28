import type { MediaType } from "./tmdb";
import { localLibrary, saveLocalTitle, removeLocalTitle } from "../lib/browserActivity";
export const listWatchlist = async () => localLibrary("watchlist");
export const saveWatchlistTitle = (type: MediaType,id: number) => saveLocalTitle("watchlist",type,id);
export const removeWatchlistTitle = async (type: MediaType,id: number) => removeLocalTitle("watchlist",type,id);
