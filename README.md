# Cinema

Cinema is a private, self-hosted entertainment library built on [xalonious/streaming-app](https://github.com/xalonious/streaming-app), copyright (c) 2026 xalonious, licensed under the MIT License. Discover movies, TV series, anime and Asian dramas with a cinematic, responsive interface. Watch through authorized external sources directly in your browser.

The application runs as one Next.js 16.4.5 / React 19 Node.js process. Its metadata cache, administrator accounts, sessions and provider settings use a persistent SQLite database. The shared profile roster uses the existing SQLite database; watchlists, favorites, viewing history, progress and preferences are stored separately per profile in bounded browser-local storage. Existing account data is preserved in the database. Poppins is bundled locally. HLS.js is loaded only for supported HLS playback.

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

Visit http://localhost:3000 and choose a profile. For profile and source management, use Administrator sign in at the bottom of the profile launcher with the administrator credentials from the environment file. The first successful administrator sign-in initializes the SQLite account using a salted scrypt password hash. After that, the database owns the credential. Removing the bootstrap password from the environment after initial sign-in is appropriate.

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
| CINEMA_DOWNLOAD_ORIGINS | Optional comma-separated exact HTTPS origins already in CINEMA_PROVIDER_DOMAINS whose direct video files the administrator is authorized to download. Empty by default. |
| CINEMA_SECURE_COOKIES | Use true for HTTPS. The production Compose service always sets true. The local example uses false for HTTP development. |
| DATABASE_PATH | Persistent SQLite path (default ./data/streaming.db). Compose overrides it with /app/data/streaming.db. |
| IMDB_AUTO_REFRESH | Opt in to the official IMDb noncommercial dataset download and background refresh with true. Default false. |

Guest viewing is available to any device that can reach Cinema. Keep it on a trusted LAN or restricted private tailnet, not a public endpoint. Profiles can be created, renamed or archived by an administrator via the landing page. Profile names and avatars are shared across devices, but watchlists, favorites, history, progress and preferences are per-profile and browser-local, not synchronized. The original Home profile retains existing device activity. Profiles are for convenience, not access control: any guest who can reach Cinema can select any active profile. Provider configuration and defaults are shared; a manual source change only affects the current playback. Administrator login is available only when needed for profile or source management. Legacy account data remains in SQLite and protected by the existing authentication APIs.

The production configuration binds Cinema to the Ubuntu host’s loopback interface. Tailscale Serve provides the private HTTPS URL used by browsers, including features that require a secure context.

## Discovery and metadata

Cinema uses the [TMDB API](https://developer.themoviedb.org/docs/getting-started), private server-side API credentials, and a bounded SQLite response cache. Movies and series include artwork, detailed title pages, cast, recommendations, official trailers, ratings, season and episode browsing. Catalog discovery supports genre, release year, language, origin country, rating and popularity filters. Korean and Asian drama catalogs use TMDB's origin country and genre metadata. Anime catalogs use Japanese-origin animation metadata. Homepage and discovery filters support genre and sorting by popularity, rating, newest, oldest, alphabetical order and vote count.

Currently Airing Anime uses AniList airingSchedules for the previous 48 hours and next seven days, with up to 200 results, sorted by actual airing time. The in-memory schedule cache lasts ten minutes, manual refresh is throttled to two minutes, requests are coalesced, and stale results are labeled on upstream failure. A schedule card opens a Cinema title search instead of treating an AniList ID as a TMDB ID. The TMDB anime catalog uses the normal title and episode routes, preserving TMDB's distinct movie and TV identities.

TMDB cache retention respects returned cache directives. Only metadata JSON is cached. Posters and backdrops are loaded directly from the artwork CDN at appropriate resolutions. Automatic IMDb dataset updates are optional to limit resource use on low-memory systems. For individual personal, noncommercial use, see the [IMDb dataset terms](https://developer.imdb.com/non-commercial-datasets/). Start a dataset import manually with `npm run imdb:import` when needed. The worker runs out of process, retaining existing ratings on failure. TMDB ratings are available independently.

This product uses the TMDB API but is not endorsed or certified by TMDB. The approved TMDB logo and attribution are displayed in the application. Anime schedule data courtesy of [AniList](https://anilist.co/), subject to its [API terms](https://docs.anilist.co/guide/terms-of-use). Information courtesy of IMDb when its dataset is used.

## Authorized streaming providers

The original account migration disabled legacy provider entries pending authorization. New providers start disabled in the settings form. The iframe profile migration preserves current provider settings and assigns Strict to existing embeds.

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

If your authorized provider documents such a route, use a template like `https://provider.example/movie/{tmdbId}` or `https://provider.example/series/{tmdbId}/{season}/{episode}`. Templates must use the same HTTPS origin as the base URL. Movie and TV IDs remain distinct. The **Also allow these movie/TV templates for TMDB anime** option allows an existing movie or TV template to appear for recognized anime titles.

Cinema resolves provider URLs locally and the browser requests the media directly. The Content Security Policy restricts iframe, media and browser network requests to approved origins. Add any additional documented HLS CDN origins to the allowlist if necessary.

You can change enabled sources in the player, set per-account defaults, and retry a source if it fails. Third-party players may introduce their own advertising or subscription requirements. Cinema itself contains no advertising, analytics or advertising redirects.

### Iframe security profiles

- **Strict** is the default. It permits scripts, fullscreen and supported media controls in a sandbox with an isolated origin and no referrer.
- **Compatibility** is for trusted external providers. In **Manage Sources**, select only the options required by the provider's documented embed. The available sandbox options cover the provider origin and storage, in-frame forms, the Presentation API and user-initiated storage access. An independent option sends Cinema's origin as the referrer for official players that require it. Record the documentation or reason before saving. [HTML sandbox specification](https://html.spec.whatwg.org/multipage/iframe-embed-object.html#the-iframe-element), [YouTube embedded player requirements](https://developers.google.com/youtube/terms/required-minimum-functionality)

Both profiles restrict pop-ups, top-level navigation and downloads and require a different hostname from Cinema. Providers retain control over whether a title can be embedded. An iframe load event can confirm that the browser loaded a frame while actual playback remains provider-controlled.

If an authorized player documents a requirement for localStorage or origin-based requests, select **Compatibility → Provider origin and storage** and record the provider’s documentation. A `null` origin and denied storage are expected in Strict mode. Preserving the provider’s origin can resolve origin-dependent requests when the resource server permits them. The resource server still controls CORS and the browser still controls third-party storage access.

When a provider explicitly refuses embedding, record its policy or the browser’s response-header error in **Embedding refusal**. Cinema marks the source incompatible and removes it from playback and preview. The saved profile remains available if an administrator later verifies a policy change and clears the refusal. An iframe timeout or load event alone does not establish compatibility. [CSP frame-ancestors](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors), [X-Frame-Options](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Frame-Options)

### Dedicated anime sources

1. In **Settings → Manage Sources**, add or edit an authorized provider. In **Dedicated Anime Source**, select its identifier system and episode numbering. Enter its documented **Subbed / Original** and/or **Dubbed** template. Anime-only providers can leave the movie and TV templates empty.
2. For an AniList or MyAnimeList provider, Cinema searches English, Japanese, Romanized and native title variants. It ranks matches using title, format, premiere, episode count and release structure. It auto-maps only a uniquely supported release and episode range, including date-aligned split releases or continuous numbering where the metadata supports it. The confirmed AniList entry’s `idMal` supplies the separate MyAnimeList ID. [AniList Media fields](https://docs.anilist.co/reference/object/media), [TMDB season metadata](https://developer.themoviedb.org/reference/tv-season-details)
3. In **Anime Title & Episode Mappings**, enter the verified identifiers or numbering when needed. Manual values and per-episode overrides take precedence. Enter the provider season and first episode for season-based numbering, or the absolute episode corresponding to episode 1 of the TMDB season. An absolute start of `13` resolves season episode `2` to absolute episode `14`. Automatic absolute offsets require a contiguous earlier season list with known episode counts. A TMDB season-based provider uses native TMDB numbering unless explicitly overridden. For films the mapping form uses season and episode `0` to identify the film.
4. Add a **Provider Episode Override** for releases with different numbering, individual official embed IDs or unavailability. An override takes precedence over the title mapping for that provider and episode. For content from a rights holder's official channel, use the provider's documented `embed/{animeId}` path if it permits embedding and map the exact official episode ID. [YouTube embed URL format](https://developers.google.com/youtube/player_parameters)

When Cinema shows ranked **AniList candidates** on the playback error screen, an administrator can review the premiere, formats, IDs and episode totals and confirm the right entry. Set the TMDB episode range and its first AniList episode, and optionally set the provider’s absolute episode at the start of the TMDB season. Confirmed ranges persist in SQLite and appear under **Manage Sources → Anime Title & Episode Mappings → Confirmed releases**. A TMDB season spanning multiple catalog entries can have a separately confirmed range for each release.

Templates use `{animeId}` for the selected namespace and `{episode}` for the resolved episode number. For a catalog-entry URL that uses only a season’s AniList or MyAnimeList ID and an episode number, choose **Within the season or catalog entry**. Include `{season}` when the provider documents a separate season parameter. A TMDB season-based template requires it. A provider-specific embed ID can uniquely identify an episode by itself. Dedicated direct-media sources can also supply a same-origin WebVTT template with `{language}` (`en` or `fil`). Embedded players expose their own audio and caption controls.

Set **Preferred anime source**, **Anime audio** and subtitle preferences in **Settings**. If the preferred anime source is available, Cinema uses it and selects the preferred audio variant when offered. Otherwise it looks for a mapped source with the preferred audio, then uses the configured source order. The player shows the failed title, numbering or provider check for each unavailable source and offers retry and source switching. Anime episodes use TV episode paths and require provider episode URLs.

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

### Guest history and lightweight previews

Continue Watching and Recently Watched use device-local state. Direct video records progress and completion from browser playback. Cross-origin embedded sources record only that an episode was opened; exact timestamps cannot be observed and completion can be confirmed in the history row. Clearing browser data removes local activity. Featured previews use official embeddable trailers where available, muted for a short duration, one at a time, only while visible, with posters as fallback. The preference can be disabled in Settings; reduced motion and data-saving connections skip automatic previews. No media is stored or proxied by Cinema.

### Browser-direct downloads

Cinema displays Download for approved direct video files (MP4, M4V, WebM, MOV or OGV). To enable it, verify the source permits downloading, then add its exact origin to both `CINEMA_PROVIDER_DOMAINS` and `CINEMA_DOWNLOAD_ORIGINS` in the server's existing environment file and recreate Cinema. The existing provider must use Direct HTML5 video. Unapproved, embed, HLS and non-file sources show Download unavailable. No extra iframe permissions are granted.

The button links directly to the authorized original URL. The browser or file server controls whether it saves a file or opens it in a separate tab; no video is fetched, stored, proxied or transcoded by Cinema. Do not share content unless you have permission to do so.

### Subtitles

An administrator may set an authorized WebVTT template for a direct provider using the appropriate movie or episode placeholders and `{language}` (en or fil). The subtitle origin must match the provider's base origin. The remote provider must permit cross-origin subtitle access. Both language tracks appear where the browser can load them. Set subtitle language and size in Settings. Subtitle delay controls adjust accessible loaded cues. Local SRT and VTT uploads are handled in the browser, with SRT timestamps converted to WebVTT; files do not leave the browser.

OpenSubtitles was investigated. Its current API requires a developer key, application identification, appropriate account authorization and a release-specific file selection/download flow. No credentials or release mapping were supplied. Automatic download is therefore pending authorized configuration and matching implementation. See [OpenSubtitles API guide](https://blog.opensubtitles.com/opensubtitles/how-to-build-a-movie-subtitle-finder-cli-with-python-and-the-opensubtitles-api).

## Ubuntu deployment with Docker Compose and Tailscale Serve

Use `/srv/homelab/compose/cinema/` on the Ubuntu homelab when deployment is authorized. Install Docker Engine 28 or later with Compose and connect the host to the tailnet. Enable MagicDNS and HTTPS certificates. Docker Engine versions before 28 can expose a loopback-published port to other hosts on the same network segment. [Docker port publishing](https://docs.docker.com/engine/network/port-publishing), [Tailscale HTTPS prerequisites](https://tailscale.com/docs/features/tailscale-serve)

Clone the private repository into the deployment directory using authenticated Git. Prepare the local environment file before starting the service.

```bash
cd /srv/homelab/compose/cinema
umask 077
if [ ! -f .env ]; then cp .env.example .env; fi
chmod 600 .env
nano .env
docker compose config --quiet
docker compose build cinema
docker compose up -d cinema
docker compose ps cinema
curl --fail http://127.0.0.1:3010/api/health/ping
```

Set the Ubuntu instance’s bootstrap administrator password, TMDB key, and approved provider origins in `.env`. Compose publishes port `3010` on `127.0.0.1` and forces `CINEMA_SECURE_COOKIES=true`. The container uses the existing named volume for SQLite and runs as a non-root user. The loopback HTTP address is for the proxy and health probes. Use the Tailscale HTTPS address for browser sign-in.

Check existing Serve routes before adding Cinema. If another service uses the HTTPS root on port 443, choose an unused HTTPS port with `--https` and use the URL shown in the status output. Keep the route in Tailscale Serve for tailnet-only access. [Tailscale Serve CLI](https://tailscale.com/docs/reference/tailscale-cli/serve), [Private Docker server example](https://tailscale.com/docs/solutions/host-private-server-docker)

```bash
sudo tailscale serve status
sudo tailscale serve --bg --https=443 http://127.0.0.1:3010
sudo tailscale serve status
```

Verify that Serve reports tailnet-only access and the target `http://127.0.0.1:3010`. Open the reported `https://…ts.net` URL from an authorized tailnet device, sign in, and check that `cinema_session` has the `Secure`, `HttpOnly`, and `SameSite=Strict` attributes. Confirm sign-in and playback on the HTTPS address and verify that the service is unreachable from a device outside the tailnet. Restrict access to the intended devices or users with your tailnet policy. [Tailscale Serve configuration](https://tailscale.com/docs/features/tailscale-serve)

After initial sign-in, clear the bootstrap password from .env and re-create the Cinema service when convenient. Always retain the administrator credential in your password manager.

### Recreate providers and anime mappings privately

1. On the local instance, open **Settings → Manage Sources**. Record only the authorized provider names, exact origins, documented URL templates, playback format, ordering, and iframe policy decisions you intend to recreate. Keep any notes on a private device. Leave credentials, cookies, API keys, signed URLs and access tokens out of the notes and repository.
2. Add the approved origins to the Ubuntu instance’s private `.env` and recreate the Cinema container to load the allowlist. In the HTTPS interface, recreate and enable the sources after verifying the provider permits playback from the new Cinema address. Reapply documented Compatibility permissions and recorded embedding refusals. Keep TMDB and bootstrap authentication values in the target’s `.env` or a password manager.
3. Under **Anime Title & Episode Mappings**, recreate verified title/season mappings with separate TMDB, AniList and MyAnimeList IDs and the correct season or absolute offsets. Recreate any episode overrides against the new provider entry. For a previously confirmed split or alternate release, open the affected episode and confirm its AniList candidate and TMDB episode range again. Verify the identifiers, bounds, and audio variants before playback.
4. Create the desired viewer accounts on the target and set their source and subtitle preferences. This procedure transfers selected configuration through the admin UI. Leave `streaming.db` and its WAL and SHM files in private storage, outside Git and shared artifacts.

### Backup, update and rollback

The entire SQLite database includes personal account data, hashes, sessions, provider settings, metadata, viewing progress and optional IMDb tables. Back up using SQLite's online backup API so WAL data is included.

```bash
cd /srv/homelab/compose/cinema
umask 077
mkdir -p backups
chmod 700 backups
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

Run `node scripts/test-profiles-airing.mjs` on Node 24 for focused profile storage, additive SQLite roster, schedule-pagination/cache and sort tests. These mock AniList and do not verify live episode availability. The older account-centric browser integration tests need adaptation to the guest/profile launcher; full production build and live iPhone behavior require verification.

```bash
npm run lint
npm run typecheck
npm run build
npm test
```

The integration tests start a local production server with a disposable SQLite database, random test credentials and test-only metadata fixtures. They cover authentication, provider authorization, iframe profiles, anime title and episode mappings, discovery, title details, seasons, per-account libraries, preferences and playback progress. Set `CINEMA_TEST_BROWSER` to a local Chromium or Chrome executable to check the iframe sandbox, origin-dependent requests, anime playback and responsive layouts at 390, 768 and 1440px. `CINEMA_TEST_DEV=true` runs the suite against the development server and checks the browser for React navigation warnings. `CINEMA_TEST_LIVE_VIDEO=true` uses the public W3C Sintel test clip and HLS.js Big Buck Bunny example for browser-direct playback checks. `CINEMA_TEST_LIVE_ANIME_MAPPING=true` checks real AniList and MyAnimeList identifiers from an isolated TMDB season fixture, and `CINEMA_TEST_LIVE_ANIME=true` checks the airing schedule. For the Docker-style output, build with `CINEMA_STANDALONE=1` and run the suite with `CINEMA_TEST_STANDALONE=true`. `CINEMA_TEST_MEASURE=true` samples the local Windows server's memory and idle CPU. Screenshots and temporary databases are stored in `.test-build`, which is ignored by Git.

The suite verifies HTTPS proxy redirects, Secure session cookies, provider administration and cross-origin rejection with the forwarded headers Tailscale Serve uses. Set `CINEMA_TEST_SECURE_COOKIES=true` to also verify that the application issues Secure cookies independently of the forwarded protocol, as configured in Compose.

For design and React performance guidance, the project-level Vercel skills are in .agents/skills. See [PROJECT_STATUS.md](PROJECT_STATUS.md) for the audit, implementation record, actual verification and pending credential-dependent work.

## License

The upstream application is MIT-licensed. See [LICENSE](LICENSE). Metadata, provider content and third-party artwork remain subject to their respective rights and usage terms.
