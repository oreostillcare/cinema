import "server-only";
import { randomUUID } from "node:crypto";
import { getDatabase } from "./db/connection";
import ServiceError from "./ServiceError";
import { DEFAULT_PROFILE, avatarValid, profileIdValid, type CinemaProfile } from "../profiles";

// Additive table; leave the existing schema version and all account data alone.
// Older Cinema builds can still open the database if an image rollback is needed.
const initialized = new WeakSet<object>();
function database() {
  const db = getDatabase();
  if(initialized.has(db))return db;
  db.exec("CREATE TABLE IF NOT EXISTS cinema_profiles (id TEXT PRIMARY KEY, name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 24), avatar TEXT NOT NULL, created_at INTEGER NOT NULL, archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)))");
  db.prepare("INSERT OR IGNORE INTO cinema_profiles(id,name,avatar,created_at) VALUES(?,?,?,0)").run(DEFAULT_PROFILE,"Home","iris");
  initialized.add(db);
  return db;
}
export function profiles() {
  return database().prepare("SELECT id,name,avatar FROM cinema_profiles WHERE archived=0 ORDER BY created_at,id").all() as unknown as CinemaProfile[];
}
function validated(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw ServiceError.validationFailed("Invalid profile.");
  const { name, avatar, id } = input as Record<string, unknown>;
  const label = typeof name === "string" ? name.trim() : "";
  if (!label || label.length > 24 || /[\u0000-\u001f\u007f]/.test(label) || !avatarValid(avatar)) throw ServiceError.validationFailed("Use a name of 1–24 characters and a valid avatar.");
  return {name:label,avatar,id};
}
export function addProfile(input: unknown) {
  const profile = validated(input);
  const id = randomUUID();
  const result = database().prepare("INSERT INTO cinema_profiles(id,name,avatar,created_at) SELECT ?,?,?,? WHERE (SELECT count(*) FROM cinema_profiles WHERE archived=0)<12").run(id,profile.name,profile.avatar,Date.now());
  if (!result.changes) throw ServiceError.conflict("A maximum of 12 profiles is supported.");
  return profiles();
}
export function editProfile(input: unknown) {
  const profile = validated(input);
  if (!profileIdValid(profile.id)) throw ServiceError.validationFailed("Invalid profile ID.");
  const result = database().prepare("UPDATE cinema_profiles SET name=?,avatar=? WHERE id=? AND archived=0").run(profile.name,profile.avatar,profile.id);
  if (!result.changes) throw ServiceError.notFound("Profile not found.");
  return profiles();
}
export function archiveProfile(input: unknown) {
  const id = input && typeof input === "object" && "id" in input ? input.id : null;
  if (!profileIdValid(id) || id === DEFAULT_PROFILE) throw ServiceError.validationFailed("The original Home profile cannot be removed.");
  const result = database().prepare("UPDATE cinema_profiles SET archived=1 WHERE id=? AND archived=0").run(id);
  if (!result.changes) throw ServiceError.notFound("Profile not found.");
  return profiles();
}
