import "server-only";
import { transaction } from "../db/transactions";
import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { IframePermission, Provider } from "../../providers/types";
import { iframePermissions, strictIframeSettings } from "../../providers/iframe";
import ServiceError from "../ServiceError";
import { validateProvider } from "./validation";
import { requireProviderOrigin } from "./allowlist";

const columns = `id,name,base_url AS baseUrl,movie_template AS movieTemplate,tv_template AS tvTemplate,
 enabled,is_default AS isDefault,priority,created_at AS createdAt,updated_at AS updatedAt,
 playback_mode AS playbackMode,anime_enabled AS animeEnabled,subtitle_template AS subtitleTemplate,
 iframe_profile AS iframeProfile,iframe_permissions AS iframePermissions,iframe_send_origin AS iframeSendOrigin,iframe_documentation AS iframeDocumentation,iframe_refusal AS iframeRefusal,
 anime_id_type AS animeIdType,anime_numbering AS animeNumbering,anime_template AS animeTemplate,anime_dub_template AS animeDubTemplate,anime_subtitle_template AS animeSubtitleTemplate`;
function fromRow(row: unknown): Provider {
  const p = row as Omit<Provider, "iframePermissions"> & { iframePermissions: string };
  const permissions: unknown = JSON.parse(p.iframePermissions);
  const valid = p.playbackMode === "embed" && p.iframeProfile === "compatibility" && !!p.iframeDocumentation && Array.isArray(permissions) && (permissions.length > 0 || p.iframeSendOrigin) && permissions.every(token => iframePermissions.some(permission => permission.token === token));
  const iframe = valid ? { iframeProfile: p.iframeProfile, iframePermissions: permissions as IframePermission[], iframeSendOrigin: !!p.iframeSendOrigin, iframeDocumentation: p.iframeDocumentation } : strictIframeSettings;
  return { ...p, ...iframe, enabled: !!p.enabled, isDefault: !!p.isDefault, animeEnabled: !!p.animeEnabled };
}
export class ProviderRepository {
  constructor(readonly db: DatabaseSync, readonly request?: Request) {}
  list() { return this.db.prepare(`SELECT ${columns} FROM stream_providers ORDER BY priority,created_at,id`).all().map(fromRow); }
  get(id: string) {
    const row = this.db.prepare(`SELECT ${columns} FROM stream_providers WHERE id=?`).get(id);
    if (!row) throw ServiceError.notFound("Provider not found");
    return fromRow(row);
  }
  save(raw: unknown, id?: string, compatibilityApproved = true) {
    const p = validateProvider(raw);
    requireProviderOrigin(p, this.request, p.iframeProfile === "compatibility" && compatibilityApproved);
    return transaction(this.db, () => {
      const previous = id ? this.get(id) : null;
      if (previous && p.iframeProfile === "compatibility" && !compatibilityApproved) {
        const changedOrigin = new URL(previous.baseUrl).origin !== new URL(p.baseUrl).origin;
        const changedPermissions = p.iframePermissions.length !== previous.iframePermissions.length || p.iframePermissions.some(permission => !previous.iframePermissions.includes(permission));
        if (changedOrigin || changedPermissions || p.iframeSendOrigin !== previous.iframeSendOrigin) throw ServiceError.validationFailed("Reapprove the iframe compatibility options and documentation for the updated source.");
      }
      if (this.list().some(row => row.baseUrl === p.baseUrl && row.id !== id)) throw ServiceError.conflict("A provider with this base URL already exists");
      if (!id && this.list().length >= 50) throw ServiceError.conflict("At most 50 providers can be configured");
      if (p.isDefault) this.db.prepare("UPDATE stream_providers SET is_default=0,updated_at=? WHERE is_default=1").run(Date.now());
      const now = Date.now();
      const providerId = id ?? randomUUID();
      const priority = previous?.priority ?? Math.max(-1, ...this.list().map(row => row.priority)) + 1;
      this.db.prepare(`INSERT INTO stream_providers
        (id,name,base_url,movie_template,tv_template,enabled,is_default,priority,created_at,updated_at,playback_mode,anime_enabled,subtitle_template,iframe_profile,iframe_permissions,iframe_send_origin,iframe_documentation,iframe_refusal,anime_id_type,anime_numbering,anime_template,anime_dub_template,anime_subtitle_template)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
        name=excluded.name,base_url=excluded.base_url,movie_template=excluded.movie_template,tv_template=excluded.tv_template,
        enabled=excluded.enabled,is_default=excluded.is_default,updated_at=excluded.updated_at,
        playback_mode=excluded.playback_mode,anime_enabled=excluded.anime_enabled,subtitle_template=excluded.subtitle_template,
        iframe_profile=excluded.iframe_profile,iframe_permissions=excluded.iframe_permissions,iframe_send_origin=excluded.iframe_send_origin,iframe_documentation=excluded.iframe_documentation,iframe_refusal=excluded.iframe_refusal,
        anime_id_type=excluded.anime_id_type,anime_numbering=excluded.anime_numbering,anime_template=excluded.anime_template,anime_dub_template=excluded.anime_dub_template,anime_subtitle_template=excluded.anime_subtitle_template`).run(
        providerId, p.name, p.baseUrl, p.movieTemplate, p.tvTemplate, +p.enabled, +p.isDefault, priority,
        previous?.createdAt ?? now, now, p.playbackMode, Number(p.animeEnabled), p.subtitleTemplate, p.iframeProfile, JSON.stringify(p.iframePermissions), Number(p.iframeSendOrigin), p.iframeDocumentation, p.iframeRefusal, p.animeIdType, p.animeNumbering, p.animeTemplate, p.animeDubTemplate, p.animeSubtitleTemplate);
      this.ensureDefault();
      return this.get(providerId);
    }, "IMMEDIATE");
  }
  private ensureDefault() {
    if (!this.db.prepare("SELECT 1 FROM stream_providers WHERE is_default=1").get()) {
      this.db.prepare(`UPDATE stream_providers SET is_default=1,updated_at=? WHERE id=(
        SELECT id FROM stream_providers WHERE enabled=1 AND iframe_refusal IS NULL AND (movie_template IS NOT NULL OR tv_template IS NOT NULL) ORDER BY priority,created_at,id LIMIT 1)`).run(Date.now());
    }
  }
  update(id: string, patch: unknown) {
    return transaction(this.db, () => {
      if (!patch || typeof patch !== "object" || Array.isArray(patch)) throw ServiceError.validationFailed("Expected a provider object");
      const { priority: _priority, createdAt: _createdAt, updatedAt: _updatedAt, id: _id, ...current } = this.get(id);
      void _priority; void _createdAt; void _updatedAt; void _id;
      const changes = patch as Record<string, unknown>;
      const merged = { ...current, ...changes };
      if (changes.enabled === false) merged.isDefault = false;
      if (changes.playbackMode === "video" || changes.playbackMode === "hls") merged.iframeRefusal = null;
      if (!merged.movieTemplate && !merged.tvTemplate && changes.isDefault === undefined) merged.isDefault = false;
      if (changes.iframeProfile === "strict" || (changes.playbackMode !== undefined && changes.playbackMode !== "embed")) {
        if (!Object.hasOwn(changes, "iframeProfile")) merged.iframeProfile = "strict";
        if (!Object.hasOwn(changes, "iframePermissions")) merged.iframePermissions = [];
        if (!Object.hasOwn(changes, "iframeSendOrigin")) merged.iframeSendOrigin = false;
        if (!Object.hasOwn(changes, "iframeDocumentation")) merged.iframeDocumentation = null;
      }
      const compatibilityApproved = changes.iframeProfile === "compatibility" && Array.isArray(changes.iframePermissions) && typeof changes.iframeDocumentation === "string" && (!current.iframeSendOrigin || typeof changes.iframeSendOrigin === "boolean");
      return this.save(merged, id, compatibilityApproved);
    }, "IMMEDIATE");
  }
  delete(id: string) {
    transaction(this.db, () => { this.get(id); this.db.prepare("DELETE FROM stream_providers WHERE id=?").run(id); this.ensureDefault(); }, "IMMEDIATE");
  }
  reorder(ids: string[]) {
    transaction(this.db, () => {
      const existing = this.list();
      if (ids.length !== existing.length || new Set(ids).size !== ids.length || ids.some(id => !existing.some(p => p.id === id))) {
        throw ServiceError.validationFailed("Ordering must contain every provider exactly once");
      }
      const stmt = this.db.prepare("UPDATE stream_providers SET priority=?,updated_at=? WHERE id=?");
      ids.forEach((id, index) => stmt.run(index, Date.now(), id));
    }, "IMMEDIATE");
    return this.list();
  }
}
