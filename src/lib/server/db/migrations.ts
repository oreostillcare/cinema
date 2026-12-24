import "server-only";
import { transaction } from "./transactions";
import type { DatabaseSync } from "node:sqlite";
import { seedProviders } from "../providers/seed";

const migrations = [String.raw`
  CREATE TABLE api_cache (
    cache_key TEXT PRIMARY KEY, response_json TEXT NOT NULL,
    created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
    stale_until INTEGER NOT NULL, last_accessed INTEGER NOT NULL, response_size INTEGER NOT NULL
  );
  CREATE INDEX api_cache_stale ON api_cache(stale_until);
  CREATE INDEX api_cache_lru ON api_cache(last_accessed);
  CREATE TABLE imdb_ratings (
    imdb_id TEXT PRIMARY KEY, average_rating REAL NOT NULL CHECK(average_rating BETWEEN 0 AND 10),
    vote_count INTEGER NOT NULL CHECK(vote_count >= 0), updated_at INTEGER NOT NULL
  );
  CREATE TABLE imdb_mappings (
    media_type TEXT NOT NULL CHECK(media_type IN ('movie','tv')), tmdb_id INTEGER NOT NULL,
    imdb_id TEXT, updated_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
    PRIMARY KEY(media_type, tmdb_id)
  );
  CREATE INDEX imdb_mappings_expiry ON imdb_mappings(expires_at);
  CREATE TABLE import_metadata (
    id INTEGER PRIMARY KEY CHECK(id = 1), last_attempt INTEGER, last_success INTEGER,
    last_failure INTEGER, status TEXT NOT NULL DEFAULT 'idle', duration_ms INTEGER,
    row_count INTEGER NOT NULL DEFAULT 0, last_error TEXT, source_url TEXT,
    source_etag TEXT, source_modified TEXT, source_bytes INTEGER, peak_rss_bytes INTEGER
  );
  INSERT INTO import_metadata(id) VALUES(1);
  CREATE TABLE job_locks (name TEXT PRIMARY KEY, owner TEXT NOT NULL, expires_at INTEGER NOT NULL);
  CREATE TABLE cache_statistics (name TEXT PRIMARY KEY, value INTEGER NOT NULL);
`, String.raw`
  CREATE TABLE stream_providers (
    id TEXT PRIMARY KEY, name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 80),
    base_url TEXT NOT NULL UNIQUE, movie_template TEXT, tv_template TEXT,
    enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
    is_default INTEGER NOT NULL DEFAULT 0 CHECK(is_default IN (0,1) AND (is_default = 0 OR enabled = 1)),
    priority INTEGER NOT NULL DEFAULT 0 CHECK(priority >= 0),
    discovery_method TEXT NOT NULL CHECK(discovery_method IN ('registry','metadata','inference','manual')),
    movie_verified INTEGER NOT NULL DEFAULT 0 CHECK(movie_verified IN (0,1)),
    tv_verified INTEGER NOT NULL DEFAULT 0 CHECK(tv_verified IN (0,1)),
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
    CHECK(movie_template IS NOT NULL OR tv_template IS NOT NULL)
  );
  CREATE UNIQUE INDEX stream_providers_default ON stream_providers(is_default) WHERE is_default = 1;
  CREATE INDEX stream_providers_order ON stream_providers(enabled, priority, created_at);
`, String.raw`
  ALTER TABLE stream_providers DROP COLUMN discovery_method;
  ALTER TABLE stream_providers DROP COLUMN movie_verified;
  ALTER TABLE stream_providers DROP COLUMN tv_verified;
`, String.raw`
  CREATE TABLE imdb_top_rated (
    media_type TEXT PRIMARY KEY CHECK(media_type IN ('movie','tv')),
    results_json TEXT NOT NULL,
    import_success INTEGER NOT NULL,
    prepared_at INTEGER NOT NULL
  );
`, String.raw`
  CREATE TABLE watchlist (
    media_type TEXT NOT NULL CHECK(media_type IN ('movie','tv')),
    tmdb_id INTEGER NOT NULL CHECK(tmdb_id > 0),
    title_json TEXT NOT NULL,
    added_at INTEGER NOT NULL,
    PRIMARY KEY(media_type, tmdb_id)
  );
  CREATE INDEX watchlist_added ON watchlist(added_at DESC);
`, String.raw`
  CREATE TABLE recently_played (
    media_type TEXT NOT NULL CHECK(media_type IN ('movie','tv')),
    tmdb_id INTEGER NOT NULL CHECK(tmdb_id > 0),
    title_json TEXT NOT NULL,
    last_played_at INTEGER NOT NULL,
    PRIMARY KEY(media_type, tmdb_id)
  );
  CREATE INDEX recently_played_time ON recently_played(last_played_at DESC);
`, String.raw`
  UPDATE stream_providers SET is_default=0, enabled=0;
  ALTER TABLE stream_providers ADD COLUMN playback_mode TEXT NOT NULL DEFAULT 'embed' CHECK(playback_mode IN ('embed','video','hls'));
  ALTER TABLE stream_providers ADD COLUMN anime_enabled INTEGER NOT NULL DEFAULT 0 CHECK(anime_enabled IN (0,1));
  ALTER TABLE stream_providers ADD COLUMN subtitle_template TEXT;
  CREATE TABLE users (
    id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','viewer')),
    preferences TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL
  );
  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
  CREATE INDEX sessions_expiry ON sessions(expires_at);
  CREATE TABLE user_library (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK(kind IN ('watchlist','favorite','history','viewed')),
    media_type TEXT NOT NULL CHECK(media_type IN ('movie','tv')),
    tmdb_id INTEGER NOT NULL CHECK(tmdb_id > 0), title_json TEXT NOT NULL, updated_at INTEGER NOT NULL,
    PRIMARY KEY(user_id,kind,media_type,tmdb_id)
  );
  CREATE INDEX user_library_recent ON user_library(user_id,kind,updated_at DESC);
  CREATE TABLE playback_progress (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    media_type TEXT NOT NULL CHECK(media_type IN ('movie','tv')),
    tmdb_id INTEGER NOT NULL, season INTEGER NOT NULL, episode INTEGER NOT NULL,
    position REAL NOT NULL, duration REAL NOT NULL, watched INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL, PRIMARY KEY(user_id,media_type,tmdb_id,season,episode)
  );
`, String.raw`
  ALTER TABLE stream_providers ADD COLUMN iframe_profile TEXT NOT NULL DEFAULT 'strict' CHECK(iframe_profile IN ('strict','compatibility'));
  ALTER TABLE stream_providers ADD COLUMN iframe_permissions TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(iframe_permissions) AND json_type(iframe_permissions) = 'array');
  ALTER TABLE stream_providers ADD COLUMN iframe_documentation TEXT CHECK(iframe_documentation IS NULL OR length(iframe_documentation) <= 1000);
`, String.raw`
  CREATE TABLE stream_providers_new (
    id TEXT PRIMARY KEY, name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 80),
    base_url TEXT NOT NULL UNIQUE, movie_template TEXT, tv_template TEXT,
    enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
    is_default INTEGER NOT NULL DEFAULT 0 CHECK(is_default IN (0,1) AND (is_default = 0 OR enabled = 1)),
    priority INTEGER NOT NULL DEFAULT 0 CHECK(priority >= 0), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
    playback_mode TEXT NOT NULL DEFAULT 'embed' CHECK(playback_mode IN ('embed','video','hls')),
    anime_enabled INTEGER NOT NULL DEFAULT 0 CHECK(anime_enabled IN (0,1)), subtitle_template TEXT,
    iframe_profile TEXT NOT NULL DEFAULT 'strict' CHECK(iframe_profile IN ('strict','compatibility')),
    iframe_permissions TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(iframe_permissions) AND json_type(iframe_permissions) = 'array'),
    iframe_documentation TEXT CHECK(iframe_documentation IS NULL OR length(iframe_documentation) <= 1000),
    anime_id_type TEXT NOT NULL DEFAULT 'tmdb' CHECK(anime_id_type IN ('tmdb','anilist','mal','provider')),
    anime_numbering TEXT NOT NULL DEFAULT 'season' CHECK(anime_numbering IN ('season','absolute')),
    anime_template TEXT, anime_dub_template TEXT, anime_subtitle_template TEXT,
    CHECK(movie_template IS NOT NULL OR tv_template IS NOT NULL OR anime_template IS NOT NULL OR anime_dub_template IS NOT NULL)
  );
  INSERT INTO stream_providers_new (id,name,base_url,movie_template,tv_template,enabled,is_default,priority,created_at,updated_at,playback_mode,anime_enabled,subtitle_template,iframe_profile,iframe_permissions,iframe_documentation)
    SELECT id,name,base_url,movie_template,tv_template,enabled,is_default,priority,created_at,updated_at,playback_mode,anime_enabled,subtitle_template,iframe_profile,iframe_permissions,iframe_documentation FROM stream_providers;
  DROP TABLE stream_providers;
  ALTER TABLE stream_providers_new RENAME TO stream_providers;
  CREATE UNIQUE INDEX stream_providers_default ON stream_providers(is_default) WHERE is_default = 1;
  CREATE INDEX stream_providers_order ON stream_providers(enabled, priority, created_at);
  CREATE TABLE anime_title_mappings (
    media_type TEXT NOT NULL CHECK(media_type IN ('movie','tv')), tmdb_id INTEGER NOT NULL CHECK(tmdb_id>0), season INTEGER NOT NULL,
    anilist_id INTEGER CHECK(anilist_id>0), mal_id INTEGER CHECK(mal_id>0),
    source_season INTEGER CHECK(source_season>0), first_episode INTEGER CHECK(first_episode>0), absolute_start INTEGER CHECK(absolute_start>0),
    PRIMARY KEY(media_type,tmdb_id,season), CHECK((media_type='movie' AND season=0) OR (media_type='tv' AND season>0))
  );
  CREATE TABLE anime_episode_sources (
    provider_id TEXT NOT NULL REFERENCES stream_providers(id) ON DELETE CASCADE,
    media_type TEXT NOT NULL CHECK(media_type IN ('movie','tv')), tmdb_id INTEGER NOT NULL CHECK(tmdb_id>0), season INTEGER NOT NULL, episode INTEGER NOT NULL,
    id_type TEXT NOT NULL CHECK(id_type IN ('tmdb','anilist','mal','provider')), numbering TEXT NOT NULL CHECK(numbering IN ('season','absolute')),
    external_id TEXT, source_season INTEGER CHECK(source_season>0), source_episode INTEGER NOT NULL CHECK(source_episode>0),
    PRIMARY KEY(provider_id,media_type,tmdb_id,season,episode),
    CHECK((media_type='movie' AND season=0 AND episode=0) OR (media_type='tv' AND season>0 AND episode>0))
  );
`, String.raw`
  ALTER TABLE anime_episode_sources ADD COLUMN available INTEGER NOT NULL DEFAULT 1 CHECK(available IN (0,1));
`, String.raw`
  ALTER TABLE anime_episode_sources ADD COLUMN provider_origin TEXT;
  UPDATE anime_episode_sources SET provider_origin=(SELECT base_url FROM stream_providers WHERE id=provider_id);
`, String.raw`
  ALTER TABLE stream_providers ADD COLUMN iframe_send_origin INTEGER NOT NULL DEFAULT 0 CHECK(iframe_send_origin IN (0,1));
  CREATE INDEX anime_episode_sources_title ON anime_episode_sources(media_type,tmdb_id,season,episode);
`, String.raw`
  CREATE TABLE anime_confirmed_mappings (
    media_type TEXT NOT NULL CHECK(media_type IN ('movie','tv')), tmdb_id INTEGER NOT NULL CHECK(tmdb_id>0), season INTEGER NOT NULL,
    anilist_id INTEGER NOT NULL CHECK(anilist_id>0), mal_id INTEGER CHECK(mal_id>0),
    episode_count INTEGER NOT NULL CHECK(episode_count>0), absolute_start INTEGER CHECK(absolute_start>0), expires_at INTEGER NOT NULL,
    PRIMARY KEY(media_type,tmdb_id,season), CHECK((media_type='movie' AND season=0) OR (media_type='tv' AND season>0))
  );
`, String.raw`
  ALTER TABLE stream_providers ADD COLUMN iframe_refusal TEXT CHECK(iframe_refusal IS NULL OR length(iframe_refusal) BETWEEN 1 AND 500);
  -- Recompute earlier automatic matches with the new ambiguity checks.
  DROP TABLE anime_confirmed_mappings;
  CREATE TABLE anime_confirmed_mappings (
    media_type TEXT NOT NULL CHECK(media_type IN ('movie','tv')), tmdb_id INTEGER NOT NULL CHECK(tmdb_id>0), season INTEGER NOT NULL,
    anilist_id INTEGER NOT NULL CHECK(anilist_id>0), mal_id INTEGER CHECK(mal_id>0),
    first_tmdb_episode INTEGER NOT NULL, last_tmdb_episode INTEGER NOT NULL CHECK(last_tmdb_episode>=first_tmdb_episode),
    first_provider_episode INTEGER NOT NULL CHECK(first_provider_episode>0), absolute_start INTEGER CHECK(absolute_start>0),
    confirmed_by_admin INTEGER NOT NULL DEFAULT 0 CHECK(confirmed_by_admin IN (0,1)), expires_at INTEGER,
    PRIMARY KEY(media_type,tmdb_id,season,first_tmdb_episode,last_tmdb_episode),
    CHECK((media_type='movie' AND season=0 AND first_tmdb_episode=0 AND last_tmdb_episode=0) OR
          (media_type='tv' AND season>0 AND first_tmdb_episode>0)),
    CHECK((confirmed_by_admin=1 AND expires_at IS NULL) OR (confirmed_by_admin=0 AND expires_at IS NOT NULL))
  );
`];

export function migrate(db: DatabaseSync) {
  transaction(db, () => {
    const version = db.prepare("PRAGMA user_version").get()!.user_version as number;
    if (version > migrations.length) throw new Error("Database schema is newer than this application");
    for (let i = version; i < migrations.length; i++) {
      db.exec(migrations[i]);
      if (i === 1) seedProviders(db, process.env.STREAM_SOURCE);
      db.exec(`PRAGMA user_version = ${i + 1}`);
    }
  }, "IMMEDIATE");
}
