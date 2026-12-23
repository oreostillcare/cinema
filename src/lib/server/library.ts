import "server-only";
import type { MediaType, SearchResult } from "@/api/tmdb";
import { getDatabase } from "./db/connection";
import { getMovieDetails, getTvDetails } from "./tmdbService";
import { normalizeSearchResult } from "./tmdbTransforms";

export type LibraryKind = "watchlist" | "favorite" | "history" | "viewed";

export function listLibrary(userId: string, kind: LibraryKind, limit = -1) {
  return { results: getDatabase().prepare("SELECT title_json FROM user_library WHERE user_id=? AND kind=? ORDER BY updated_at DESC LIMIT ?")
    .all(userId, kind, limit).map((row: { title_json: unknown }) => JSON.parse(row.title_json as string) as SearchResult) };
}

export async function saveLibrary(userId: string, kind: LibraryKind, type: MediaType, id: number) {
  const db = getDatabase();
  const saved = db.prepare("SELECT title_json FROM user_library WHERE user_id=? AND media_type=? AND tmdb_id=? LIMIT 1").get(userId, type, id);
  const title = saved?.title_json as string | undefined ?? JSON.stringify(normalizeSearchResult({ ...await (type === "movie" ? getMovieDetails(id) : getTvDetails(id)), id, media_type: type }));
  db.prepare(`INSERT INTO user_library VALUES (?,?,?,?,?,?) ON CONFLICT(user_id,kind,media_type,tmdb_id)
    DO UPDATE SET updated_at=excluded.updated_at`).run(userId, kind, type, id, title, Date.now());
  return listLibrary(userId, kind);
}

export function removeLibrary(userId: string, kind: LibraryKind, type: MediaType, id: number) {
  getDatabase().prepare("DELETE FROM user_library WHERE user_id=? AND kind=? AND media_type=? AND tmdb_id=?").run(userId, kind, type, id);
  return listLibrary(userId, kind);
}
