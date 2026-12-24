# Cinema project status

## Baseline audit — 23 December 2026

The original repository is `xalonious/streaming-app`, MIT licensed. The clean baseline is commit `0ee24ad5f1789bb0a56f8fb56401c2e72fac3a78`, preserved locally by `checkpoint/cinema-baseline-2026-12-23`.

| Area | Existing implementation | Development priorities |
| --- | --- | --- |
| Architecture | Next.js 16.4.3 App Router, React 19, Tailwind 4, Node 24, SQLite WAL | Preserve the single application and existing routes |
| Discovery | TMDB movie and series metadata, genres, search suggestions, people, seasons, trailers and related titles | Add dedicated discovery and filters for anime, dramas and releases |
| UI | Backdrop slideshow, poster carousels, detail screens, catalog grid | Establish a cohesive dark cinema design with responsive navigation and loading/error states |
| Playback | Configurable movie and TV HTTPS iframe templates | Disable unverified sources, restrict management, explicitly allow approved domains and support direct media |
| Storage | Shared watchlist and seven-day recently played records | Profile-scoped libraries, durable history and actual progress when available |
| Security | Joi validation, same-origin checks, management rate limiting, API headers | Local credentials, hashed passwords, sessions, admin checks and page security headers |
| Efficiency | Persistent bounded TMDB cache, throttled upstream requests, optional ratings fallback | Reduce background workload, avoid video proxying, verify resource use locally |
| Deployment | Local npm scripts, production default port 2222 | Multi-stage container, persistent data, health check and LAN-only binding at port 3010 |

At the baseline commit, the database had six migrations covering the metadata cache, IMDb data, provider registry, watchlist and recent playback. VidSrc was seeded enabled without verified authorization. The site lacked local authentication or an administrative role. Iframe loading was recorded as playback, and the automatic IMDb dataset import began at startup when its data was missing or stale. Production configuration and TMDB credentials were absent.

## Implementation plan

1. Verify the requested Vercel skills, install locked dependencies, and consult the Next.js version-specific documentation.
2. Refresh typography, theme, responsive navigation and catalog presentation, retaining working title and season browsing.
3. Extend cached TMDB discovery with dedicated movie, series, anime and regional collections. Keep AniList identifiers distinct from TMDB IDs.
4. Introduce an explicit domain allowlist, authorized provider settings, sandboxed iframe handling and browser-direct playback for supported URLs.
5. Add local accounts and durable per-account library and playback state. Expose controls only when the selected source supports them.
6. Protect application routes and administration, limit expensive background work, and review privacy and metadata attribution.
7. Verify lint, types, production build, local behavior and responsive layouts. Prepare a private Docker Compose deployment and document configuration, backups and rollback.

## Deployment boundary

Development and checks took place locally. Deployment files target `192.168.1.200:3010`, container `josh_cinema`, and `/srv/homelab/compose/cinema/`. Server deployment requires the owner's confirmation. The existing homelab services were untouched.

## Implementation results

| Phase | Delivered |
| --- | --- |
| Audit and skills | Local baseline checkpoint, both requested official Vercel skills installed and read, Next.js version-specific guides consulted. |
| Interface | Cinema brand, locally bundled Poppins, dark blue-violet visual identity, smaller cinematic hero, pauseable slideshow, responsive navigation, poster collections, discover/search/library/settings pages, loading and error states. |
| Discovery | TMDB-backed movie, series, anime, recent, Korean and Asian collections and URL-based filters. AniList airing schedule with separate identities, cached temporarily in memory. Existing detail, actor, trailer and season browsing retained and crew details added. |
| Playback | Administrator-managed sources, exact-origin allowlist and CSP, per-provider iframe profiles, dedicated anime templates and title/episode mappings, manual switching, direct video and on-demand HLS.js, timeouts, and manual and automatic episode navigation. |
| User library | Administrator and viewer accounts, independent watchlists/favorites, recently viewed titles, history, direct playback resume, watched episodes and explicitly marked embed viewing. |
| Subtitles and preferences | Authorized WebVTT templates, browser-local SRT conversion, subtitle language/size/appearance/delay, HLS audio preferences, auto-next and per-account preferred sources. |
| Security and efficiency | Salted scrypt passwords, hashed opaque session tokens, HttpOnly SameSite cookies, protected API routes, same-origin checks, management and login rate limits, CSP, secure-cookie configuration, zero automatic IMDb imports by default, bounded metadata cache. Patched Next.js from 16.4.3 to 16.4.5. |
| Deployment | Multi-stage standalone Dockerfile, loopback-only Compose service for Tailscale Serve, Secure session cookies, non-root runtime, persistent SQLite volume, health check, and deployment and recovery instructions in README. |

Schema migration 7 keeps existing provider IDs/templates but disables all preexisting sources. The first administrator account receives a copy of the existing legacy watchlist and recently played rows. New history and playback state are profile-specific. Legacy history represents the earlier application's recorded player opens. Original legacy tables are retained for migration and recovery.

The project-level skills are pinned to upstream commit `18e8440f8e9eebe072fe1617bf19af957e942a97`. The React skill's published name is `vercel-react-best-practices`. The final review reduced render-blocking artwork and eager loads, added explicit image sizes and fallbacks, deferred offscreen poster rendering with CSS content visibility, made hero motion pauseable, used URL filters, added accessible labels and focus states, and moved large optional playback code behind dynamic imports. Home metadata calls execute concurrently with the existing bounded upstream limiter. The IMDb live-rating stream closes immediately when automatic imports are off and no rating dataset exists.

## Verification — 23 December 2026

| Check | Actual result |
| --- | --- |
| TypeScript | Passed (`npm run typecheck` and build type checking) |
| ESLint | Passed with zero warnings |
| Next.js production build | Passed, including `CINEMA_STANDALONE=1` standalone output |
| Dependency audit | Both production and full dependency audits found zero vulnerabilities after updating Next.js and the compatible development-only minimatch dependency. |
| Automated integration tests | Passed against both regular and standalone builds using isolated test databases and fixture TMDB data. Authentication, admin authorization, disabled seed providers, allowlist and same-origin checks, search/discovery, details, episodes, favorites, watchlists, history, preferences, progress and cross-account isolation exercised. |
| AniList | Live request returned 12 anime records through the application route. |
| Browser UI | Chromium at 390, 768 and 1440px, no horizontal page overflow or page exceptions in automated checks. Homepage, discovery, title details and mobile settings screenshots inspected. Fixture artwork loaded on earlier passes and the fallback appeared during intermittent CDN/browser loading. |
| Direct video | Browser directly played the W3C-hosted Sintel test clip, loaded a local SRT file as WebVTT and submitted real playback progress. |
| HLS | Browser directly played the HLS.js public Big Buck Bunny multi-rendition example, displayed quality selections and changed the rendition. |
| Docker | Docker CLI is absent from the Windows environment. Standalone build packaging and local launch verified, Linux image and Compose runtime remain untested. |

The final responsive and playback screenshots are under `.test-build/cinema-1798032182989/` (ignored by Git). Earlier screenshots with loaded TMDB fixture artwork are in `.test-build/cinema-1798031638238/`. These use intentionally labeled test titles and public artwork. Fixture data is never installed into the production database.

### Provider and anime verification — 24 December 2026

| Source or check | Result |
| --- | --- |
| Controlled cross-origin iframe | Chrome ran scripts and exposed fullscreen in both profiles. Strict isolated the origin and omitted the referrer. Compatibility applied the selected origin and referrer settings. Both blocked pop-ups and top-level navigation. API validation rejected download permissions. |
| Controlled anime sources | API checks covered distinct AniList, MyAnimeList and TMDB IDs, season and absolute numbering, episode overrides, unavailable mappings and dedicated WebVTT URL resolution. Chrome selected the preferred anime source and switched between dubbed and subbed variants. |
| Controlled provider episode embed | Chrome played silent video in a Strict iframe using the mapped provider episode ID. |
| W3C Sintel sample | Chrome played the MP4 directly and loaded a local SRT track. [W3C video demo](https://www.w3.org/2010/05/video/mediaevents.html) |
| HLS.js Big Buck Bunny sample | Chrome played the HLS stream directly and switched rendition. [HLS.js project and demo](https://github.com/video-dev/hls.js) |
| Configured entertainment sources | VidSrc and official anime catalogs were outside the live playback checks. |

The production build, type checking, lint and integration suite passed. The browser run used an isolated database and saved screenshots in `.test-build/cinema-1798092871337/`. Existing enabled sources keep their settings and receive the Strict profile. The anime preference is stored independently of the movie and TV preferences.

### Playback resolution follow-up — 24 December 2026

- Cinema now caches confirmed AniList and linked MyAnimeList IDs separately from manual mappings. The resolver checks the TMDB title, premiere and season episode count, and reports ambiguous matches, incomplete metadata, provider configuration issues and episodes outside the confirmed release. Chrome exercised navigation between auto-mapped episode URLs and displayed the ambiguity and playback error states.
- The live metadata check confirmed Frieren season 1 with AniList `154587` and MyAnimeList `52991` using a TMDB season fixture and a live AniList query. Existing and new numbering modes were separately verified with fixture seasons. The local AniEmbed record now counts episodes within each catalog entry, matching its documented URL shape. Its sandbox approval remains Strict. [AniList metadata fields](https://anilist.gitbook.io/anilist-apiv2-docs/docs/reference/object/media), [AniEmbed endpoint documentation](https://aniembed.se/?page=1)
- In the isolated Chrome fixture, Strict produced a `null` origin and blocked localStorage and a request that required the provider’s origin. The approved Compatibility profile restored storage and the request succeeded under the fixture server’s CORS policy. Both profiles blocked pop-ups, top-level navigation and downloads. Browser-direct W3C MP4 and HLS.js sample playback passed again. Playback through the configured entertainment services remains unverified. Screenshots are in `.test-build/cinema-1798094726972-451345f3/`.
- The player receives resolved route parameters from the server. Chrome navigated between episodes in development mode without the React `use()` warning. The QA harness forwarded development diagnostics and filtered Fast Refresh updates during the test. Lint, type checking, the production build and integration tests passed.

### Embedding refusals and ranked anime releases

- **Iframe verification.** Chrome showed `sandbox="allow-scripts"` in Strict and `sandbox="allow-scripts allow-same-origin"` after loading the saved Compatibility profile. Storage and the fixture server’s origin-dependent request worked with the approved setting. Pop-ups, top-level navigation and downloads stayed restricted. Chrome blocked a separate fixture with `frame-ancestors 'none'` and `X-Frame-Options: DENY`. Recording the policy made the source unavailable for playback and preview while retaining its saved profile. The public W3C MP4 and HLS.js samples played directly. The configured entertainment providers had no saved Compatibility approvals and were outside the live playback checks.
- **Anime verification.** Fixtures exercised Romanized aliases, differing counts for ongoing releases, split seasons and continuous numbering. An ambiguous release showed ranked candidates and played only after the administrator confirmed an entry and episode range. Chrome reopened another episode using that persisted entry and absolute offset. Live AniList metadata for Frieren supplied the verified AniList and linked MyAnimeList IDs. Earlier automatically cached matches are recomputed with the updated checks. Manual mappings remain in their existing tables.
- **Checks.** Lint, type checking, the production build, integrations and Chrome passed. Screenshots are in `.test-build/cinema-1798095840610-5c787c5f/`.

### Ubuntu production configuration

- The Compose CLI validated the loopback binding at `127.0.0.1:3010`, the named SQLite volume and the enforced Secure cookie setting. The README documents the private Tailscale Serve route and describes how to recreate approved providers and anime release mappings through the admin interface.
- Chrome verified WebCrypto, sign-in, Secure session cookies and a provider settings change through a local HTTPS reverse proxy. Integration tests also verified proxy redirects and rejected cross-origin mutations. The Next.js standalone production build, lint and type checking passed. The Linux container and the actual tailnet route are pending host verification when deployment is authorized.

### Actual local resource measurement

Windows standalone Node.js production server, after integration and browser playback QA with automatic IMDb imports disabled. Working set **131.9 MiB**, private memory **144.1 MiB**, CPU **0.00% of one logical core** over one five-second idle interval. This is a local measured sample, not an estimate of the Dell/Linux container or an active-load maximum. Measure the live container once deployment is authorized.

## Configuration and outstanding verification

- Local `.env.local` was generated with an administrator bootstrap password and is ignored by Git. Supply `TMDB_API_KEY` before live discovery testing. The administrator may configure their own credentials before first sign-in.
- Configure actual authorized provider origins and URL templates. No entertainment provider was preapproved. The tests used public software/video test sources, only inside disposable QA databases.
- True live TMDB search, catalog completeness, regional availability, exact provider embedding and external captions require the owner's valid metadata key and approved providers. Test HLS multiple audio tracks and mobile Safari on sources/devices that expose those features.
- OpenSubtitles API requirements were investigated. Automatic retrieval is pending account credentials, usage authorization and release-specific matching. Native/direct authorized WebVTT and browser-local SRT/VTT processing are implemented and the local SRT flow was verified. Intro/outro timing is unavailable until a source provides reliable cue data.
- Docker installation, Linux build and actual Dell resource measurements are pending authorized server testing. Follow the README for private deployment, backup, updates and rollback.
