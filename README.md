# Cinema

Cinema is a private, self-hosted entertainment library built on [xalonious/streaming-app](https://github.com/xalonious/streaming-app), copyright (c) 2026 xalonious, licensed under the MIT License. Discover movies, TV series, anime and Asian dramas with a cinematic, responsive interface. Watch through authorized external sources directly in your browser.

The application runs as one Next.js 16.4.5 / React 19 Node.js process. Its metadata cache, accounts, sessions, provider settings, personal libraries and playback progress use a persistent SQLite database. Poppins is bundled locally. HLS.js is loaded only for supported HLS playback.

## Run locally

Requirements: Node.js 24 (or a supported Node version with `node:sqlite`), npm, a TMDB developer API key, and rights to use your configured streaming sources.

On Windows PowerShell:

```powershell
npm.cmd ci
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
```

Open `.env.local` in your editor. Supply your TMDB key and choose a unique administrator username and password of at least 12 characters (or use the generated bootstrap password if the local configuration already exists). Keep the file private.

```powershell
npm.cmd run dev
```

Visit http://localhost:3000. Sign in with the administrator credentials from the environment file. The first successful administrator sign-in initializes the SQLite account using a salted scrypt password hash. After that, the database owns the credential. Removing the bootstrap password from the environment after initial sign-in is appropriate.

On Linux, use `npm` instead of `npm.cmd` and copy `.env.example` to `.env.local` if the local file does not already exist.

For a local production build:

```bash
npm ci
npm run build
npm start
```

Open http://localhost:3010. Metadata is unavailable until a valid TMDB key is configured. The account, settings and provider management work independently of TMDB.

## Configuration

| Variable | Purpose |
| --- | --- |
| TMDB_API_KEY | Private TMDB developer API key. |
| CINEMA_ADMIN_USER | First administrator username (default admin). |
| CINEMA_ADMIN_PASSWORD | First administrator password, 12–128 characters. |
| CINEMA_PROVIDER_DOMAINS | Comma-separated exact HTTPS origins or public domain names confirmed to be authorized. |
| CINEMA_SECURE_COOKIES | Set to true when serving Cinema via HTTPS. Default false permits the specified private HTTP LAN deployment. |
| DATABASE_PATH | Persistent SQLite path (default ./data/streaming.db). Compose overrides it with /app/data/streaming.db. |
| IMDB_AUTO_REFRESH | Opt in to the official IMDb noncommercial dataset download and background refresh with true. Default false. |

Use Settings to create viewer accounts, manage permitted providers as an administrator, save playback preferences and sign out. Each account has a separate watchlist, favorites, history, recently viewed titles, preferences and playback progress. Sessions expire after seven days. Authentication and mutation routes are server-validated. Provider management is restricted to administrator accounts.

For LAN use, restrict the application to a trusted network. HTTP does not encrypt credentials or cookies in transit. For remote private access, arrange a private HTTPS reverse proxy or approved private VPN setup separately and turn on secure cookies. The Compose file only publishes the designated LAN port.

## Discovery and metadata

Cinema uses the [TMDB API](https://developer.themoviedb.org/docs/getting-started), private server-side API credentials, and a bounded SQLite response cache. Movies and series include artwork, detailed title pages, cast, recommendations, official trailers, ratings, season and episode browsing. Catalog discovery supports genre, release year, language, origin country, rating and popularity filters. Korean and Asian drama catalogs use TMDB's origin country and genre metadata. Anime catalogs use Japanese-origin animation metadata, with airing dates used for the currently airing collection.

AniList provides a supplementary airing schedule from its GraphQL API. Schedule data is cached in memory for five minutes, with request coalescing and retry backoff. Each schedule link goes to the original AniList entry; an AniList ID is never passed as a TMDB ID. The TMDB anime catalog uses the normal title and episode routes, preserving TMDB's distinct movie and TV identities.

TMDB cache retention respects returned cache directives. Only metadata JSON is cached. Posters and backdrops are loaded directly from the artwork CDN at appropriate resolutions. Automatic IMDb dataset updates are optional to limit resource use on low-memory systems. For individual personal, noncommercial use, see the [IMDb dataset terms](https://developer.imdb.com/non-commercial-datasets/). Start a dataset import manually with `npm run imdb:import` when needed. The worker runs out of process, retaining existing ratings on failure. TMDB ratings are available independently.

This product uses the TMDB API but is not endorsed or certified by TMDB. The approved TMDB logo and attribution are displayed in the application. Anime schedule data courtesy of [AniList](https://anilist.co/), subject to its [API terms](https://docs.anilist.co/guide/terms-of-use). Information courtesy of IMDb when its dataset is used.

## Authorized streaming providers

All existing provider entries are disabled during migration because prior authorization is unverified. New providers also start disabled in the settings form.

1. Confirm that your source permits your account to access and embed or play the relevant content.
2. Add its exact HTTPS origin to `CINEMA_PROVIDER_DOMAINS` and restart Cinema.
3. Sign in as administrator, open **Settings → Manage Sources**, then **Add Provider**.
4. Enter the provider's documented base URL and templates. Enable the source only when authorized.
5. Choose a playback format and set ordering/default preferences.

Template placeholders:

| Type | Required tokens |
| --- | --- |
| Movie | `{tmdbId}` |
| TV episode | `{tmdbId}`, `{season}`, `{episode}` |

For example, if your authorized provider documents such a route, use `https://provider.example/movie/{tmdbId}` or `https://provider.example/series/{tmdbId}/{season}/{episode}`. These are placeholders, not working sources. Templates must use the same HTTPS origin as the base URL. Movie and TV IDs remain distinct, and the anime compatibility option enables a provider for TMDB anime titles.

Cinema validates provider domains, template syntax, HTTPS, positive identifiers and origin equivalence. Provider URLs are resolved locally and no server-side request is sent to a video host. A browser content security policy also restricts iframe, media and network requests to approved origins. Add any additional documented HLS CDN origins to the allowlist if genuinely necessary. Cross-origin embeds use a restricted iframe sandbox. Some providers' embedding policies or required sandbox permissions may make them incompatible.

You can change enabled sources in the player, set per-account defaults, and retry a source if it fails. Third-party players may introduce their own advertising or subscription requirements. Cinema itself contains no advertising, analytics or advertising redirects.

### Playback capabilities

| Capability | Direct HTML5 / HLS | Cross-origin embed |
| --- | --- | --- |
| Play, pause, seek, volume, fullscreen, speed, picture-in-picture | Native browser support, where available | Provider controls |
| HLS quality and audio tracks | HLS.js when the manifest exposes tracks; native Safari controls may differ | Provider controls |
| English/Filipino and other subtitle tracks | Authorized WebVTT tracks or uploaded local SRT/VTT | Provider controls |
| Resume and playback progress | Actual browser playback state persisted per account | Player cannot observe cross-origin playback |
| Episode navigation | Previous/next based on TMDB episodes; optional auto-next on end | Manual previous/next |
| Watched status | On actual video end | Explicit Mark Watched action |
| Intro/outro skipping | Requires trustworthy timestamps from the source; no timings are assumed | Provider controls |

Direct video uses HTML5 controls, plays inline on supported mobile browsers, and starts only after user interaction. HLS uses native playback where supported and loads HLS.js otherwise. Quality and track selections are shown only when the manifest exposes options.

For keyboard navigation, focus the native video controls. F toggles fullscreen when supported, M toggles mute, and browser-native media shortcuts remain available.

### Subtitles

An administrator may set an authorized WebVTT template for a direct provider using the appropriate movie or episode placeholders and `{language}` (en or fil). The subtitle origin must match the provider's base origin. The remote provider must permit cross-origin subtitle access. Both language tracks appear where the browser can load them. Set subtitle language and size in Settings. Subtitle delay controls adjust accessible loaded cues. Local SRT and VTT uploads are handled in the browser, with SRT timestamps converted to WebVTT; files do not leave the browser.

OpenSubtitles was investigated. Its current API requires a developer key, application identification, appropriate account authorization and a release-specific file selection/download flow. No credentials or release mapping were supplied. Automatic download is therefore pending authorized configuration and matching implementation. See [OpenSubtitles API guide](https://blog.opensubtitles.com/opensubtitles/how-to-build-a-movie-subtitle-finder-cli-with-python-and-the-opensubtitles-api).

## Docker Compose deployment

Target Ubuntu host: Dell OptiPlex 3046 Micro, 192.168.1.200, port 3010, directory `/srv/homelab/compose/cinema/`. Use these commands after confirming deployment with the server owner.

Copy or clone this repository into the dedicated deployment directory, then:

```bash
cd /srv/homelab/compose/cinema
cp .env.example .env
chmod 600 .env
nano .env
docker compose config --quiet
docker compose build cinema
docker compose up -d cinema
docker compose ps cinema
docker compose logs --tail=100 cinema
```

The multi-stage Dockerfile uses a Node 24 slim runtime, Next.js standalone output and non-root user. Compose starts only `josh_cinema`, with a named volume for SQLite and configuration persisted in SQLite plus the protected environment file. The health check tests server/database responsiveness. Only `192.168.1.200:3010` is published. Visit http://192.168.1.200:3010 from the LAN. Existing Jellyfin, Immich, AdGuard Home, Homepage, Portainer, Cockpit and Tailscale services use their independent deployments.

After initial sign-in, clear the bootstrap password from .env and re-create the Cinema service when convenient. Always retain the administrator credential in your password manager.

### Backup, update and rollback

The entire SQLite database includes personal account data, hashes, sessions, provider settings, metadata, viewing progress and optional IMDb tables. Back up using SQLite's online backup API so WAL data is included.

```bash
cd /srv/homelab/compose/cinema
mkdir -p backups
docker compose exec -T cinema node -e 'const {DatabaseSync,backup}=require("node:sqlite"); const db=new DatabaseSync("/app/data/streaming.db"); backup(db,"/app/data/cinema-backup.db").then(()=>db.close()).catch(e=>{console.error(e.message);process.exit(1)})'
docker compose cp cinema:/app/data/cinema-backup.db backups/cinema-backup.db
chmod 600 backups/cinema-backup.db
docker image tag josh-cinema:local josh-cinema:previous
```

Keep a separate protected backup of .env. After backing up, update the source from your chosen branch, then build and recreate only Cinema.

```bash
git pull --ff-only
docker compose build cinema
docker compose up -d --no-deps cinema
docker compose ps cinema
docker compose logs --tail=100 cinema
```

Rollback to the previous image if needed. Since a new release may migrate the schema, restore its matching pre-update backup while Cinema is stopped.

```bash
docker compose stop cinema
docker image tag josh-cinema:previous josh-cinema:local
docker compose run --rm --no-deps -v "$PWD/backups:/backup:ro" --entrypoint sh cinema -c 'set -eu; stamp=$(date +%s); for file in streaming.db streaming.db-wal streaming.db-shm; do if [ -f "/app/data/$file" ]; then mv "/app/data/$file" "/app/data/$file.$stamp.old"; fi; done; cp /backup/cinema-backup.db /app/data/streaming.db; chmod 600 /app/data/streaming.db'
docker compose up -d --no-deps --no-build cinema
```

The restore procedure preserves replaced database files in the Cinema volume. Use backups of the correct application version. Never copy just the live .db while ignoring WAL. Do not place the SQLite database on a network filesystem.

### Resource measurements

After deployment, inspect the actual service under idle and representative browsing loads:

```bash
docker stats --no-stream josh_cinema
docker compose exec -T cinema node -p "process.version"
docker compose ps cinema
```

Container and homelab memory measurements require testing on that machine. Video bandwidth travels directly from the selected source to the browser.

## Verification

```bash
npm run lint
npm run typecheck
npm run build
npm test
```

The integration tests start a local production server with a disposable SQLite database, random test credentials and test-only metadata fixtures. They cover authentication, provider authorization, discovery, title details, seasons, per-account libraries, preferences and playback progress. Set CINEMA_TEST_BROWSER to a local Chromium or Chrome executable to include visual checks at 390, 768 and 1440px. Optional CINEMA_TEST_LIVE_VIDEO=true uses the publicly available W3C Sintel test clip and HLS.js Big Buck Bunny example for browser-direct playback checks. CINEMA_TEST_LIVE_ANIME=true exercises AniList's public GraphQL metadata. For the Docker-style output, build with CINEMA_STANDALONE=1 and run the suite with CINEMA_TEST_STANDALONE=true. CINEMA_TEST_MEASURE=true samples the local Windows server's memory and idle CPU. Screenshots and temporary databases are stored in .test-build, which is ignored by Git.

For design and React performance guidance, the project-level Vercel skills are in .agents/skills. See [PROJECT_STATUS.md](PROJECT_STATUS.md) for the audit, implementation record, actual verification and pending credential-dependent work.

## License

The upstream application is MIT-licensed. See [LICENSE](LICENSE). Metadata, provider content and third-party artwork remain subject to their respective rights and usage terms.
