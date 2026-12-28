import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, cpSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

// This integration suite uses a disposable database with synthetic metadata.
// It exercises the built application without a TMDB key or an external video provider.
const directory = resolve(".test-build", `cinema-${Date.now()}-${randomBytes(4).toString("hex")}`);
mkdirSync(directory, { recursive: true });
const dbPath = join(directory, "test.db");
const port = Number(process.env.CINEMA_TEST_PORT || 3012);
const base = `http://127.0.0.1:${port}`;
const password = randomBytes(20).toString("hex");
const standalone = process.env.CINEMA_TEST_STANDALONE === "true";
const development = process.env.CINEMA_TEST_DEV === "true";
const secureCookies = process.env.CINEMA_TEST_SECURE_COOKIES === "true";
const serverDirectory = standalone ? resolve(".next/standalone") : process.cwd();
if (standalone) {
  cpSync("public", join(serverDirectory, "public"), { recursive: true });
  cpSync(".next/static", join(serverDirectory, ".next/static"), { recursive: true });
  cpSync("runtime", join(serverDirectory, "runtime"), { recursive: true });
}
function installAniListFixtures() {
  const fetchUpstream = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    if (String(url) !== "https://graphql.anilist.co" || !options?.body) return fetchUpstream(url, options);
    const { query, variables } = JSON.parse(options.body);
    if (!query.includes("ConfirmAnime")) return process.env.CINEMA_TEST_LIVE_ANIME === "true" ? fetchUpstream(url, options) : Response.json({ data: { Page: { media: [] } } });
    const names = Object.entries(variables).filter(([key]) => key.startsWith("title"));
    if (names.some(([, title]) => title === "Frieren: Beyond Journey's End")) return fetchUpstream(url, options);
    const data = Object.fromEntries(names.map(([key, title]) => {
      const matching = ["Fixture Confirmed Series", "Fixture Confirmed Series Season 2"].includes(title);
      const base = { id: 76543, idMal: 54321, format: "TV", title: { english: matching ? "Fixture Confirmed Series 2nd Season" : title }, synonyms: [], startDate: { year: 2025, month: 1, day: 2 }, episodes: 2 };
      let entries = [];
      if (matching) entries = [base, { ...base, id: 11, startDate: { year: 2025, month: 6, day: 2 } }, { ...base, id: 13, format: "MOVIE" }, { ...base, id: 14, title: { english: "Fixture Confirmed Series Season 3" } }];
      if (title === "Fixture Ambiguous Series") entries = [base, { ...base, id: 76544, idMal: 54322, episodes: 4, title: { english: title, native: "別の公開版" } }];
      if (title === "Jizoku no Fixture") entries = [{ ...base, id: 80, idMal: 81, episodes: 12, status: "RELEASING", nextAiringEpisode: { episode: 4 }, title: { english: "Fixture in Production", romaji: title, native: "継続のテスト" } }];
      if (title === "Fixture Split") entries = [{ ...base, id: 91, episodes: 6, title: { english: `${title} Part 1` } }, { ...base, id: 92, episodes: 3, title: { english: `${title} Part 2` }, startDate: { year: 2025, month: 4, day: 2 } }];
      if (title === "Fixture Continuing") entries = [{ ...base, id: 93, episodes: 8, startDate: { year: 2024, month: 1, day: 2 } }];
      return [key.replace("title", "result"), { media: entries }];
    }));
    return Response.json({ data });
  };
}
const preload = `--import=data:text/javascript,${encodeURIComponent(`(${installAniListFixtures.toString()})();`)}`;
const child = spawn(process.execPath, standalone ? ["server.js"] : ["node_modules/next/dist/bin/next", development ? "dev" : "start", "--hostname", "127.0.0.1", "--port", String(port)], {
  cwd: serverDirectory,
  env: { ...process.env, NODE_OPTIONS: [process.env.NODE_OPTIONS, preload].filter(Boolean).join(" "), PORT: String(port), HOSTNAME: "127.0.0.1", DATABASE_PATH: dbPath, TMDB_API_KEY: "", CINEMA_ADMIN_USER: "test-admin", CINEMA_ADMIN_PASSWORD: password, CINEMA_PROVIDER_DOMAINS: "example.com,example.net,example.org,media.w3.org,test-streams.mux.dev", CINEMA_SECURE_COOKIES: String(secureCookies), IMDB_AUTO_REFRESH: "false" },
  stdio: ["ignore", "pipe", "pipe"],
});
let output = "";
child.stdout.on("data", chunk => { output += chunk; });
child.stderr.on("data", chunk => { output += chunk; });

function forwardRequest(url, { method, headers, body }) {
  // Node fetch supplies its own Host header, while Tailscale Serve forwards the browser's host.
  return new Promise((resolveResponse, reject) => {
    const proxyRequest = httpRequest(url, { method, headers, timeout: 10000 }, async incoming => {
      try {
        const responseHeaders = new Headers();
        for (let i = 0; i < incoming.rawHeaders.length; i += 2) responseHeaders.append(incoming.rawHeaders[i], incoming.rawHeaders[i + 1]);
        const chunks = [];
        for await (const chunk of incoming) chunks.push(chunk);
        resolveResponse(new Response(Buffer.concat(chunks), { status: incoming.statusCode, headers: responseHeaders }));
      } catch (error) { reject(error); }
    });
    proxyRequest.on("error", reject);
    proxyRequest.on("timeout", () => proxyRequest.destroy(new Error("HTTPS proxy fixture request timed out")));
    proxyRequest.end(body);
  });
}

async function request(path, { method = "GET", body, cookie, origin, headers, status = 200 } = {}) {
  const options = { method, redirect: "manual", headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}), ...(origin ? { Origin: origin } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined };
  const response = await (headers?.Host ? forwardRequest(base + path, options) : fetch(base + path, options));
  assert.equal(response.status, status, `${method} ${path}: ${response.status}${response.status === status ? "" : ` ${await response.text()}`}`);
  return response;
}

async function createProvider(cookie, body) {
  return (await request("/api/providers", { method: "POST", cookie, status: 201, body })).json();
}

async function signIn(username, secret) {
  const response = await request("/api/auth", { method: "POST", body: { username, password: secret } });
  const header = response.headers.get("set-cookie");
  assert.ok(header?.includes("HttpOnly") && header.includes("SameSite=Strict"));
  assert.equal(/;\s*Secure(?:;|$)/i.test(header), secureCookies);
  return header.split(";")[0];
}

async function checkHttpsIngress() {
  const host = "cinema.qa.ts.net";
  const origin = `https://${host}`;
  const headers = { Host: host, "X-Forwarded-Host": host, "X-Forwarded-Proto": "https" };
  const redirect = await request("/settings", { headers, status: 307 });
  assert.equal(new URL(redirect.headers.get("location"), origin).href, `${origin}/login`);
  const login = await request("/api/auth", { method: "POST", body: { username: "test-admin", password }, origin, headers });
  const cookieHeader = login.headers.get("set-cookie");
  assert.match(cookieHeader, /;\s*Secure(?:;|$)/i);
  assert.match(cookieHeader, /;\s*HttpOnly(?:;|$)/i);
  assert.match(cookieHeader, /;\s*SameSite=Strict(?:;|$)/i);
  const cookie = cookieHeader.split(";")[0];
  const homeRedirect = await request("/login", { headers, cookie, status: 307 });
  assert.equal(new URL(homeRedirect.headers.get("location"), origin).href, `${origin}/`);
  const profile = await (await request("/api/auth", { headers, cookie })).json();
  assert.equal(profile.user.role, "admin");
  const body = { subtitleLanguage: "off" };
  await request("/api/auth", { method: "PATCH", origin, headers, cookie, body });
  await request("/api/auth", { method: "PATCH", origin: "https://unapproved.example.org", headers, cookie, body, status: 403 });
  const preview = { type: "movie", provider: { name: "Proxy health fixture", baseUrl: "https://example.com", movieTemplate: "https://example.com/video/{tmdbId}" } };
  await request("/api/providers/preview", { method: "POST", origin, headers, cookie, body: preview });
  await request("/api/providers/preview", { method: "POST", origin: "https://unapproved.example.org", headers, cookie, body: preview, status: 403 });
  const logout = await request("/api/auth", { method: "DELETE", origin, headers, cookie });
  const expiredCookie = logout.headers.get("set-cookie");
  assert.match(expiredCookie, /;\s*Secure(?:;|$)/i);
  assert.match(expiredCookie, /;\s*Max-Age=0(?:;|$)/i);
  console.log("HTTPS proxy checks passed for same-origin redirects, Secure cookies, provider administration and cross-origin rejection.");
}

const movie = { id: 550, title: "Fixture Film", media_type: "movie", release_date: "2025-01-02", poster_path: "/pB8BM7pdSp6B6Ih7QZ4DrQ3PmJK.jpg", backdrop_path: "/hZkgoQYus5vegHoetLkCJzb17zJ.jpg", overview: "A sample synopsis used for local interface verification.", vote_average: 8, vote_count: 100, genre_ids: [18], genres: [{ id: 18, name: "Drama" }], runtime: 120, credits: { cast: [] }, videos: { results: [] }, original_language: "en" };
const tv = { id: 1399, name: "Fixture Series", media_type: "tv", first_air_date: "2025-01-02", poster_path: "/1XS1oqL89opfnbLl8WnZY1O1uJx.jpg", backdrop_path: "/suopoADq0k8YZr4dQXcU6pToj6s.jpg", overview: "A television metadata fixture.", vote_average: 8.5, vote_count: 100, genre_ids: [18], genres: [{ id: 18, name: "Drama" }], number_of_seasons: 1, seasons: [{ id: 1, season_number: 1, name: "Season 1" }], credits: { cast: [] }, videos: { results: [] }, original_language: "en" };
const anime = { ...tv, id: 90001, name: "Fixture Anime", original_language: "ja", origin_country: ["JP"], genre_ids: [16], genres: [{ id: 16, name: "Animation" }] };
const confirmedAnime = { ...anime, id: 90003, name: "Fixture Confirmed Series", number_of_seasons: 2, seasons: [{ season_number: 1, episode_count: 12, air_date: "2024-01-02" }, { season_number: 2, name: "Season 2", episode_count: 2, air_date: "2025-01-02" }] };
const ambiguousAnime = { ...anime, id: 90004, name: "Fixture Ambiguous Series", seasons: [{ season_number: 1, episode_count: 2, air_date: "2025-01-02" }] };
const ongoingAnime = { ...anime, id: 90005, name: "Ongoing TMDB Title", original_name: "継続の物語", seasons: [{ season_number: 1, episode_count: 3, air_date: "2025-01-02" }] };
const splitAnime = { ...anime, id: 90006, name: "Fixture Split", seasons: [{ season_number: 1, episode_count: 6, air_date: "2025-01-02" }] };
const continuingAnime = { ...confirmedAnime, id: 90007, name: "Fixture Continuing", seasons: [{ season_number: 1, episode_count: 4, air_date: "2024-01-02" }, { season_number: 2, episode_count: 3, air_date: "2025-01-02" }] };
const animeEpisode = { type: "tv", tmdbId: anime.id, season: 1, episode: 2 };
const animeEndpoint = `/api/providers/anime?${new URLSearchParams(animeEpisode)}`;
const framePermissions = ["allow-same-origin"];
const compatibility = { iframeProfile: "compatibility", iframePermissions: framePermissions, iframeSendOrigin: true, iframeDocumentation: "The isolated browser fixture checks its origin and referrer." };
const page = results => ({ page: 1, total_pages: 1, results });

function seedMetadata() {
  const db = new DatabaseSync(dbPath, { timeout: 5000 });
  const statement = db.prepare("INSERT OR REPLACE INTO api_cache VALUES(?,?,?,?,?,?,?)");
  const put = (path, params, value) => {
    const query = new URLSearchParams(Object.entries(params).map(([key, value]) => [key, String(value)]));
    query.sort();
    const json = JSON.stringify(value);
    const now = Date.now();
    statement.run(`tmdb:/3${path}?${query}`, json, now, now + 3600000, now + 7200000, now, Buffer.byteLength(json));
  };
  const popular = { include_adult: false, sort_by: "popularity.desc" };
  put("/trending/all/day", { include_adult: false }, page([movie, tv, anime]));
  put("/trending/movie/day", { include_adult: false }, page([movie]));
  put("/trending/tv/day", { include_adult: false }, page([tv, anime]));
  put("/movie/popular", {}, page([movie]));
  put("/movie/top_rated", {}, page([movie]));
  put("/discover/movie", popular, page([movie]));
  put("/discover/movie", { ...popular, primary_release_year: 2025, with_genres: 18 }, page([movie]));
  put("/discover/tv", popular, page([tv]));
  const animeParams = { ...popular, with_genres: 16, with_original_language: "ja", with_origin_country: "JP" };
  put("/discover/tv", animeParams, page([anime]));
  put("/discover/tv", { ...animeParams, with_status: 0, "air_date.gte": new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10), "air_date.lte": new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10) }, page([anime]));
  put("/discover/tv", { ...popular, with_origin_country: "KR", with_genres: 18 }, page([tv]));
  put("/discover/tv", { ...popular, with_origin_country: "KR|JP|CN|TW|HK|TH|PH", with_genres: 18 }, page([tv]));
  const now = new Date();
  put("/discover/movie", { ...popular, "primary_release_date.gte": new Date(now.getTime() - 90 * 86400000).toISOString().slice(0, 10), "primary_release_date.lte": now.toISOString().slice(0, 10) }, page([movie]));
  put("/search/multi", { query: "Fixture", include_adult: false }, page([movie, tv, anime]));
  put("/genre/movie/list", {}, { genres: movie.genres });
  put("/genre/tv/list", {}, { genres: [tv.genres[0], anime.genres[0]] });
  put(`/movie/${movie.id}`, { append_to_response: "credits,videos" }, movie);
  for (const title of [tv, anime, confirmedAnime, ambiguousAnime, ongoingAnime, splitAnime, continuingAnime]) put(`/tv/${title.id}`, { append_to_response: "credits,videos,external_ids" }, title);
  for (const title of [tv, anime]) put(`/tv/${title.id}/season/1`, {}, { episodes: [{ id: 1001, episode_number: 1, name: "Pilot", runtime: 45 }, { id: 1002, episode_number: 2, name: "Second Episode", runtime: 45 }] });
  for (const title of [confirmedAnime, ambiguousAnime]) {
    const season = title.seasons.at(-1);
    put(`/tv/${title.id}/season/${season.season_number}`, {}, { ...season, episodes: [1, 2].map(episode => ({ id: 2000 + episode, season_number: season.season_number, episode_number: episode, air_date: `2025-01-0${episode + 1}` })) });
  }
  for (const [title, dates] of [[ongoingAnime, ["2025-01-02", "2025-01-09", "2025-01-16"]],
    [splitAnime, ["2025-01-02", "2025-01-09", "2025-01-16", "2025-04-02", "2025-04-09", "2025-04-16"]],
    [continuingAnime, ["2025-01-02", "2025-01-09", "2025-01-16"]]]) {
    const season = title.seasons.at(-1);
    put(`/tv/${title.id}/season/${season.season_number}`, {}, { ...season, episodes: dates.map((date, i) => ({ season_number: season.season_number, episode_number: i + 1, air_date: date })) });
  }
  put(`/tv/${ongoingAnime.id}/translations`, {}, { translations: [{ iso_639_1: "en", data: { name: "Fixture in Production" } }, { iso_639_1: "ja", data: { name: "継続のテスト" } }] });
  put(`/tv/${ongoingAnime.id}/alternative_titles`, {}, { results: [{ iso_3166_1: "JP", title: "Jizoku no Fixture" }] });
  if (process.env.CINEMA_TEST_LIVE_ANIME_MAPPING === "true") {
    const release = { id: 209867, name: "Frieren: Beyond Journey's End", original_name: "葬送のフリーレン", original_language: "ja", genres: anime.genres, seasons: [{ season_number: 1, episode_count: 28, air_date: "2023-09-29" }] };
    put(`/tv/${release.id}`, { append_to_response: "credits,videos,external_ids" }, release);
    put(`/tv/${release.id}/season/1`, {}, { air_date: "2023-09-29", episodes: Array.from({ length: 28 }, (_, index) => ({ season_number: 1, episode_number: index + 1 })) });
  }
  for (const title of [movie, tv, anime]) {
    put(`/${title.media_type}/${title.id}/images`, { include_image_language: "en,null" }, { logos: [] });
    put(`/${title.media_type}/${title.id}/recommendations`, {}, page([title === movie ? tv : movie]));
  }
  db.close();
}

async function checkProviderProfiles(admin, viewer, provider, saved) {
  assert.equal(saved.iframeProfile, "strict");
  assert.deepEqual(saved.iframePermissions, []);
  assert.equal(saved.iframeSendOrigin, false);
  const path = `/api/providers/${saved.id}`;
  const update = (body, status = 200) => request(path, { method: "PATCH", cookie: admin, status, body });
  for (const prohibited of ["allow-popups", "allow-top-navigation", "allow-downloads"]) {
    await update({ ...compatibility, iframePermissions: [prohibited] }, 400);
  }
  await update({ ...compatibility, iframeDocumentation: null }, 400);
  await update({ iframeSendOrigin: true }, 400);
  await update({ ...compatibility, iframePermissions: ["allow-storage-access-by-user-activation"] }, 400);
  await update(compatibility);
  await update({ iframePermissions: ["allow-same-origin", "allow-forms"] }, 400);
  await update({ baseUrl: "https://example.net", movieTemplate: "https://example.net/video/{tmdbId}", tvTemplate: null }, 400);
  const preview = { provider: { ...provider, ...compatibility }, type: "movie" };
  await request("/api/providers/preview", { method: "POST", cookie: viewer, body: preview, status: 403 });
  await request("/api/providers/preview", { method: "POST", cookie: admin, body: preview, headers: { "X-Forwarded-Host": "example.com" }, status: 403 });
  const resolved = await (await request("/api/providers/preview", { method: "POST", cookie: admin, body: preview })).json();
  assert.deepEqual(resolved, { url: "https://example.com/video/155", iframeProfile: "compatibility", iframePermissions: framePermissions, iframeSendOrigin: true });
  const publicProviders = await (await request("/api/providers", { cookie: viewer })).json();
  assert.equal(publicProviders.providers.find(entry => entry.id === saved.id).iframeDocumentation, null);
  const play = await request(`/play/movie/${movie.id}`, { cookie: admin });
  const frameSrc = play.headers.get("content-security-policy").split("; ").find(part => part.startsWith("frame-src "));
  assert.ok(frameSrc.split(" ").includes("https://example.com"));
  assert.ok(!frameSrc.includes("'self'") && !frameSrc.includes("unapproved.example.com"));
  const reset = await (await update({ iframeProfile: "strict" })).json();
  assert.equal(reset.iframeProfile, "strict");
  assert.deepEqual(reset.iframePermissions, []);
  assert.equal(reset.iframeSendOrigin, false);
}

async function checkAnimeMappings(admin, viewer, regular) {
  const mappings = "/api/providers/anime-mappings";
  const update = (kind, mapping, method = "PUT", status = 200) => request(mappings, { method, cookie: admin, body: { kind, mapping }, status });
  const getSources = async () => (await (await request(animeEndpoint, { cookie: viewer })).json()).sources;
  const source = (results, provider) => results.find(item => item.provider.id === provider.id);
  await request(mappings, { cookie: viewer, status: 403 });
  await request(animeEndpoint, { status: 200 });
  await request(animeEndpoint.replace("episode=2", "episode=0"), { cookie: viewer, status: 400 });
  await request(`/api/providers/${regular.id}`, { method: "PATCH", cookie: admin, body: { animeEnabled: false } });
  const empty = await (await request(animeEndpoint, { cookie: viewer })).json();
  assert.match(empty.emptyReason, /No anime provider is configured for episodes/);
  await request(`/api/providers/${regular.id}`, { method: "PATCH", cookie: admin, body: { animeEnabled: true } });
  const anilist = await createProvider(admin, { name: "AniList fixture", baseUrl: "https://example.net", animeIdType: "anilist", animeNumbering: "absolute", animeTemplate: "https://example.net/anime/{animeId}/{episode}/sub", animeDubTemplate: "https://example.net/anime/{animeId}/{episode}/dub" });
  const catalogEntry = await createProvider(admin, { name: "Catalog entry fixture", baseUrl: "https://example.net/entry", animeIdType: "anilist", animeNumbering: "season", animeTemplate: "https://example.net/entry/{animeId}/{episode}" });
  const mal = await createProvider(admin, { name: "MAL fixture", baseUrl: "https://example.org", animeIdType: "mal", animeTemplate: "https://example.org/video/{animeId}/{season}/{episode}.mp4", animeSubtitleTemplate: "https://example.org/captions/{animeId}/{season}/{episode}/{language}.vtt", playbackMode: "video" });
  const tmdb = await createProvider(admin, { name: "TMDB anime fixture", baseUrl: "https://example.net/tmdb", animeIdType: "tmdb", animeTemplate: "https://example.net/tmdb/{animeId}/{season}/{episode}" });
  const official = await createProvider(admin, { name: "Official episode fixture", baseUrl: "https://example.net/official", animeIdType: "provider", animeNumbering: "absolute", animeTemplate: "https://example.net/official/{animeId}" });
  const movieRoute = await createProvider(admin, { name: "Invalid episode route fixture", baseUrl: "https://example.net/wrong", animeTemplate: "https://example.net/embed/movie/{animeId}/{season}/{episode}" });
  const disabled = await createProvider(admin, { name: "Disabled anime fixture", baseUrl: "https://unapproved.example.com", animeTemplate: "https://unapproved.example.com/{animeId}/{season}/{episode}", enabled: false });
  await request(`/api/providers/${anilist.id}`, { method: "PATCH", cookie: admin, body: { isDefault: true }, status: 400 });
  const before = await getSources();
  assert.match(source(before, anilist).unavailableReason, /AniList title mapping/);
  assert.match(source(before, mal).unavailableReason, /MyAnimeList title mapping/);
  assert.match(source(before, official).unavailableReason, /official provider episode identifier/);
  assert.match(source(before, movieRoute).unavailableReason, /resolves to a movie route/);
  assert.match(source(before, disabled).unavailableReason, /disabled/);
  assert.deepEqual(Object.keys(source(before, disabled).provider).sort(), ["id", "name"]);
  assert.equal(source(before, tmdb).variants[0].url, `https://example.net/tmdb/${anime.id}/1/2`);
  const title = { type: "tv", tmdbId: anime.id, season: 1 };
  await update("title", { ...title, anilistId: 12345, malId: 9876, sourceSeason: 2, firstEpisode: 4, absoluteStart: 13 });
  const episode = { ...animeEpisode, providerId: official.id, idType: "provider", numbering: "absolute", externalId: "official-clip", sourceEpisode: 1 };
  await update("episode", { ...episode, externalId: "https://unapproved.example.com" }, "PUT", 400);
  await update("episode", episode);
  const available = await getSources();
  assert.deepEqual(source(available, anilist).variants.map(({ audio, url }) => [audio, url]), [["sub", "https://example.net/anime/12345/14/sub"], ["dub", "https://example.net/anime/12345/14/dub"]]);
  assert.equal(source(available, mal).variants[0].url, "https://example.org/video/9876/2/5.mp4");
  assert.equal(source(available, mal).variants[0].subtitles.fil, "https://example.org/captions/9876/2/5/fil.vtt");
  assert.equal(source(available, official).variants[0].url, "https://example.net/official/official-clip");
  assert.equal(source(available, regular).variants[0].audio, "original");
  const film = { type: "movie", tmdbId: 90002, season: 0 };
  await update("title", { ...film, anilistId: 24680 });
  const filmSources = (await (await request(`/api/providers/anime?${new URLSearchParams({ ...film, episode: 0 })}`, { cookie: viewer })).json()).sources;
  assert.equal(source(filmSources, anilist).variants[0].url, "https://example.net/anime/24680/1/sub");
  assert.match(source(filmSources, mal).unavailableReason, /MyAnimeList title mapping/);

  const automatic = async (tmdbId, season, episode) => (await (await request(`/api/providers/anime?type=tv&tmdbId=${tmdbId}&season=${season}&episode=${episode}`, { cookie: viewer })).json()).sources;
  const confirmed = await automatic(confirmedAnime.id, 2, 2);
  assert.equal(source(confirmed, anilist).variants[0].url, "https://example.net/anime/76543/14/sub");
  assert.equal(source(confirmed, catalogEntry).variants[0].url, "https://example.net/entry/76543/2");
  assert.equal(source(confirmed, mal).variants[0].url, "https://example.org/video/54321/2/2.mp4");
  const cacheDb = new DatabaseSync(dbPath, { readOnly: true });
  const cached = cacheDb.prepare("SELECT anilist_id,mal_id,last_tmdb_episode AS episode_count,absolute_start FROM anime_confirmed_mappings WHERE media_type='tv' AND tmdb_id=? AND season=2").get(confirmedAnime.id);
  cacheDb.close();
  assert.deepEqual({ ...cached }, { anilist_id: 76543, mal_id: 54321, episode_count: 2, absolute_start: 13 });
  assert.match(source(await automatic(confirmedAnime.id, 2, 3), anilist).unavailableReason, /outside the 2 episodes known/);
  assert.match(source(await automatic(ambiguousAnime.id, 1, 2), anilist).unavailableReason, /Multiple AniList entries match/);
  const reviewPath = `/api/providers/anime?type=tv&tmdbId=${ambiguousAnime.id}&season=1&episode=2`;
  const { review } = await (await request(reviewPath, { cookie: viewer })).json();
  assert.deepEqual(review.candidates.map(candidate => candidate.anilistId), [76543, 76544]);
  const guestChoice = (await (await request(reviewPath + "&candidateId=76544")).json()).sources;
  assert.equal(source(guestChoice, catalogEntry).variants[0].url, "https://example.net/entry/76544/2");
  const unchanged = await (await request(reviewPath)).json();
  assert.match(source(unchanged.sources, anilist).unavailableReason, /Multiple AniList entries match/);
  const unknownChoice = await (await request(reviewPath + "&candidateId=99999")).json();
  assert.match(source(unknownChoice.sources, anilist).unavailableReason, /Multiple AniList entries match/);
  await request(reviewPath + "&candidateId=invalid", { status: 400 });
  const choice = { type: "tv", tmdbId: ambiguousAnime.id, season: 1, episode: 2, anilistId: 76544, firstTmdbEpisode: 1, lastTmdbEpisode: 2, firstProviderEpisode: 1 };
  await request(mappings, { method: "PUT", cookie: viewer, body: { kind: "release", mapping: choice }, status: 403 });
  await update("release", { ...choice, anilistId: 99999 }, "PUT", 400);
  await update("release", { ...choice, firstTmdbEpisode: 2, lastTmdbEpisode: 1 }, "PUT", 400);
  assert.equal(source(await automatic(ongoingAnime.id, 1, 3), catalogEntry).variants[0].url, "https://example.net/entry/80/3");
  assert.equal(source(await automatic(splitAnime.id, 1, 2), catalogEntry).variants[0].url, "https://example.net/entry/91/2");
  const secondPart = await automatic(splitAnime.id, 1, 5);
  assert.equal(source(secondPart, catalogEntry).variants[0].url, "https://example.net/entry/92/2");
  assert.equal(source(secondPart, anilist).variants[0].url, "https://example.net/anime/92/5/sub");
  assert.equal(source(await automatic(continuingAnime.id, 2, 2), catalogEntry).variants[0].url, "https://example.net/entry/93/6");
  console.log("Anime metadata fixtures passed for alternate titles, weighted ongoing counts, split entries, continuous numbering and ambiguous candidates.");
  await update("title", { type: "tv", tmdbId: confirmedAnime.id, season: 2, anilistId: 99999, absoluteStart: 30 });
  const manual = await automatic(confirmedAnime.id, 2, 2);
  assert.equal(source(manual, anilist).variants[0].url, "https://example.net/anime/99999/31/sub");
  assert.match(source(manual, mal).unavailableReason, /differs from the administrator/);
  await update("title", { type: "tv", tmdbId: confirmedAnime.id, season: 2 }, "DELETE");
  assert.equal(source(await automatic(confirmedAnime.id, 2, 1), anilist).variants[0].url, "https://example.net/anime/76543/13/sub");
  if (process.env.CINEMA_TEST_LIVE_ANIME_MAPPING === "true") {
    const realMetadata = await automatic(209867, 1, 2);
    assert.equal(source(realMetadata, anilist).variants[0]?.url, "https://example.net/anime/154587/2/sub", source(realMetadata, anilist).unavailableReason);
    assert.equal(source(realMetadata, mal).variants[0]?.url, "https://example.org/video/52991/1/2.mp4", source(realMetadata, mal).unavailableReason);
    console.log("Live AniList metadata confirmed a TMDB season and its distinct MyAnimeList ID.");
  }
  const exact = { ...animeEpisode, providerId: anilist.id, idType: "anilist", numbering: "absolute", externalId: "34567", sourceEpisode: 22 };
  await update("episode", exact);
  assert.equal(source(await getSources(), anilist).variants[0].url, "https://example.net/anime/34567/22/sub");
  await update("episode", { ...exact, available: false });
  assert.match(source(await getSources(), anilist).unavailableReason, /marked unavailable/);
  await update("episode", { ...animeEpisode, providerId: anilist.id }, "DELETE");
  assert.equal(source(await getSources(), anilist).variants[0].url, "https://example.net/anime/12345/14/sub");
  await request(`/api/providers/${official.id}`, { method: "PATCH", cookie: admin, body: { baseUrl: "https://example.org/official", animeTemplate: "https://example.org/official/{animeId}" } });
  assert.match(source(await getSources(), official).unavailableReason, /earlier provider origin/);
  const ordinary = await (await request(`/api/streams/tv/${tv.id}/1/2?providerId=${anilist.id}`, { cookie: viewer })).json();
  assert.equal(ordinary.providerId, regular.id);
  const tvShortcut = await request(`/play/tv/${anime.id}`, { cookie: viewer, status: 307 });
  assert.equal(new URL(tvShortcut.headers.get("location"), base).pathname, `/play/tv/${anime.id}/1/1`);
  await request(`/play/movie/${anime.id}/1/2`, { cookie: viewer, status: 404 });
  await request("/api/auth", { method: "PATCH", cookie: admin, body: { providerAnime: anilist.id, audioPreference: "dub" } });
  const { preferences } = await (await request("/api/auth", { cookie: admin })).json();
  assert.equal(preferences.providerAnime, anilist.id);
  assert.ok(!preferences.providerTv && !preferences.providerMovie);
  console.log("Provider profile and anime source checks passed.");
  return { anilist, tmdb };
}

async function browserCheck(admin, regular, { anilist, tmdb }) {
  const executablePath = process.env.CINEMA_TEST_BROWSER;
  if (!executablePath) return;
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch({ executablePath, headless: true, args: ["--disable-dev-shm-usage", "--mute-audio"] });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    // Preserve the development handshake and React diagnostics while preventing reloads from file watching.
    if (development) await context.routeWebSocket(url => url.pathname === "/_next/hmr", socket => {
      const serverSocket = socket.connectToServer();
      serverSocket.onMessage(message => {
        if (typeof message === "string") {
          const type = JSON.parse(message).type;
          if (["reloadPage", "serverComponentChanges", "turbopack-message", "staticParamsChanged", "addedPage", "removedPage"].includes(type)) return;
        }
        socket.send(message);
      });
    });
    const tab = await context.newPage();
    const errors = [];
    const reactWarnings = [];
    tab.on("pageerror", error => errors.push(error.message));
    tab.on("console", message => {
      if (/conditional-use-of-use|called use\(\) to suspend|change in the order of Hooks|uncached promise/i.test(message.text())) reactWarnings.push({ page: tab.url(), message: message.text() });
    });
    await context.route("https://example.net/player-config", route => route.fulfill({ headers: { "Access-Control-Allow-Origin": "https://example.com" }, body: "ok" }));
    await context.route("https://example.com/video/**", async route => route.fulfill({ contentType: "text/html", body: `<!doctype html><button>Check sandbox</button><script>
      document.body.dataset.origin = window.origin;
      document.body.dataset.fullscreen = document.fullscreenEnabled;
      document.body.dataset.referrer = ${JSON.stringify((await route.request().allHeaders()).referer ?? "")};
      try { localStorage.setItem('cinema-fixture', 'test'); document.body.dataset.storage = localStorage.getItem('cinema-fixture'); }
      catch { document.body.dataset.storage = 'blocked'; }
      fetch('https://example.net/player-config').then(response => { document.body.dataset.resource = response.ok ? 'loaded' : 'failed'; }).catch(() => { document.body.dataset.resource = 'blocked'; });
      document.querySelector('button').onclick = () => {
        document.body.dataset.popupBlocked = window.open('about:blank') === null;
        try { top.location = 'about:blank'; } catch { document.body.dataset.navigationBlocked = 'true'; }
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob(['test']));
        link.download = 'fixture.txt';
        link.click();
      };
    </script>` }));
    await context.route("https://example.net/anime/**", route => route.fulfill({ contentType: "text/html", body: "<!doctype html><p>Anime source fixture</p>" }));
    await context.route("https://example.org/video/**", route => route.fulfill({ status: 404, headers: { "Access-Control-Allow-Origin": base }, body: "Unavailable test episode" }));
    await context.route("https://example.net/owned/**", route => route.fulfill({ contentType: "text/html", body: `<!doctype html><video muted playsinline></video><button>Play test video</button><script>
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      const video = document.querySelector('video');
      document.querySelector('button').onclick = () => {
        video.muted = true;
        video.srcObject = canvas.captureStream(30);
        let frame = 0;
        setInterval(() => { context.fillStyle = frame++ % 2 ? 'white' : 'black'; context.fillRect(0, 0, canvas.width, canvas.height); }, 33);
        void video.play();
      };
      video.ontimeupdate = () => { if (video.currentTime > 0.5) document.body.dataset.playing = 'true'; };
    </script>` }));
    if (development) {
      const separator = admin.indexOf("=");
      await context.addCookies([{ name: admin.slice(0, separator), value: admin.slice(separator + 1), url: base, httpOnly: true, sameSite: "Strict" }]);
    } else {
      await tab.goto(`${base}/login`);
      await tab.getByLabel("Username").fill("test-admin");
      await tab.getByLabel("Password", { exact: true }).fill(password);
      await tab.getByRole("button", { name: "Sign In" }).click();
      await tab.getByRole("heading", { name: "Trending Movies" }).waitFor();
      await tab.waitForFunction(() => [...document.querySelectorAll("img[fetchpriority=high]")].every(img => img.complete), undefined, { timeout: 10000 }).catch(() => {});
      for (const width of [390, 768, 1440]) {
        await tab.setViewportSize({ width, height: 900 });
        await tab.waitForFunction(() => [...document.querySelectorAll("img[fetchpriority=high]")].some(img => img.naturalWidth > 0), undefined, { timeout: 5000 }).catch(() => {});
        await tab.screenshot({ path: join(directory, `home-${width}.png`), animations: "disabled" });
        assert.ok(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `Home overflow at ${width}px`);
        assert.ok(await tab.getByRole("navigation", { name: width <= 950 ? "Mobile navigation" : "Main navigation" }).isVisible());
      }
      await tab.goto(`${base}/discover/movies?genre=18&year=2025`);
      await tab.getByRole("link", { name: /Fixture Film/ }).waitFor();
      await tab.waitForFunction(() => [...document.querySelectorAll(".cinema-poster img")].every(img => img.complete), undefined, { timeout: 10000 }).catch(() => {});
      await tab.screenshot({ path: join(directory, "catalog-1440.png") });
      await tab.getByRole("link", { name: /Fixture Film/ }).click();
      await tab.getByRole("button", { name: /watchlist/i }).waitFor();
      await tab.screenshot({ path: join(directory, "detail-1440.png") });
      await tab.goto(`${base}/settings`);
      await tab.getByRole("button", { name: "Manage Sources" }).waitFor();
      await tab.setViewportSize({ width: 390, height: 844 });
      await tab.screenshot({ path: join(directory, "settings-390.png"), fullPage: true });
      assert.ok(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await tab.getByRole("button", { name: "Manage Sources" }).click();
      await tab.getByText("Anime Title & Episode Mappings", { exact: true }).click();
      await tab.getByLabel("AniList ID", { exact: true }).waitFor();
      assert.ok(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await tab.setViewportSize({ width: 1440, height: 900 });
    }
    const playMovie = `${base}/play/movie/${movie.id}`;
    for (const profile of ["strict", "compatibility"]) {
      if (profile === "compatibility") await request(`/api/providers/${regular.id}`, { method: "PATCH", cookie: admin, body: compatibility });
      await tab.goto(playMovie);
      const frame = tab.locator("iframe");
      const contents = tab.frameLocator("iframe");
      const expectedOrigin = profile === "strict" ? "null" : "https://example.com";
      await contents.locator(`body[data-origin="${expectedOrigin}"][data-fullscreen="true"]`).waitFor();
      assert.equal(await frame.getAttribute("data-iframe-profile"), profile);
      assert.equal(await frame.getAttribute("sandbox"), profile === "strict" ? "allow-scripts" : "allow-scripts allow-same-origin");
      assert.equal(await contents.locator("body").getAttribute("data-referrer"), profile === "strict" ? "" : `${base}/`);
      const storage = profile === "strict" ? "blocked" : "test";
      const resource = profile === "strict" ? "blocked" : "loaded";
      await contents.locator(`body[data-storage="${storage}"][data-resource="${resource}"]`).waitFor();
      const download = tab.waitForEvent("download", { timeout: 500 }).catch(() => null);
      await contents.getByRole("button", { name: "Check sandbox" }).click();
      await contents.locator('body[data-popup-blocked="true"][data-navigation-blocked="true"]').waitFor();
      assert.equal(tab.url(), playMovie);
      assert.equal(await download, null);
    }
    console.log("Browser iframe checks passed for storage, origin-dependent CORS, fullscreen and blocked popups/navigation/downloads.");
    const refuseTemplate = "https://example.com/refused/{tmdbId}";
    await context.route("https://example.com/refused/**", route => route.fulfill({ headers: { "X-Frame-Options": "DENY", "Content-Security-Policy": "frame-ancestors 'none'" }, body: "<!doctype html><p>Refused frame body</p>" }));
    const rejected = await createProvider(admin, { name: "Refused embed fixture", baseUrl: "https://example.com/refused", movieTemplate: refuseTemplate, isDefault: true, ...compatibility });
    const refusal = tab.waitForEvent("console", { predicate: message => /frame-ancestors|X-Frame-Options/i.test(message.text()), timeout: 10000 });
    const response = tab.waitForResponse(result => result.url() === `https://example.com/refused/${movie.id}`);
    await tab.goto(playMovie);
    assert.equal(await (await response).headerValue("x-frame-options"), "DENY");
    await refusal;
    assert.equal(await tab.locator('iframe[src*="/refused/"]').getAttribute("sandbox"), "allow-scripts allow-same-origin");
    await request(`/api/providers/${rejected.id}`, { method: "PATCH", cookie: admin, body: { iframeRefusal: "Browser verified frame-ancestors 'none' and X-Frame-Options: DENY." } });
    const recorded = await (await request("/api/providers/management", { cookie: admin })).json();
    assert.match(recorded.providers.find(item => item.id === rejected.id).iframeRefusal, /frame-ancestors/);
    await request("/api/providers/preview", { method: "POST", cookie: admin, status: 409, body: { type: "movie", provider: { name: "Refused embed fixture", baseUrl: "https://example.com/refused", movieTemplate: refuseTemplate, ...compatibility } } });
    await request(`/api/streams/movie/${movie.id}?providerId=${rejected.id}`, { cookie: admin, status: 409 });
    await tab.goto(playMovie);
    await tab.locator(`iframe[src="https://example.com/video/${movie.id}"]`).waitFor();
    assert.equal(await tab.locator('iframe[src*="/refused/"]').count(), 0);
    console.log("Embedding refusal fixture stayed blocked by Chrome and was excluded after recording the refusal.");
    const playAnime = `${base}/play/tv/${anime.id}/1/2`;
    await tab.goto(playAnime);
    await tab.locator('iframe[src="https://example.net/anime/12345/14/dub"]').waitFor();
    await tab.getByRole("combobox", { name: "Anime Audio" }).selectOption("sub");
    await tab.locator('iframe[src="https://example.net/anime/12345/14/sub"]').waitFor();
    await tab.getByRole("button", { name: "Change streaming source" }).click();
    const picker = tab.getByRole("combobox", { name: "Streaming source" });
    assert.ok(await picker.locator("option").count() >= 3);
    assert.equal(await picker.inputValue(), anilist.id);
    console.log("Anime player chose its saved source and dubbed version, and switched to subbed playback.");
    await picker.selectOption({ label: "MAL fixture" });
    await tab.getByRole("button", { name: "Start Playback" }).click();
    await tab.getByRole("alert").getByText(/source could not play|playback could not start/i).waitFor();
    const embed = await createProvider(admin, { name: "Provider episode embed fixture", baseUrl: "https://example.net/owned", animeIdType: "provider", animeNumbering: "absolute", animeTemplate: "https://example.net/owned/{animeId}" });
    await request("/api/providers/anime-mappings", { method: "PUT", cookie: admin, body: { kind: "episode", mapping: { ...animeEpisode, providerId: embed.id, idType: "provider", numbering: "absolute", externalId: "test-episode", sourceEpisode: 1 } } });
    await request("/api/auth", { method: "PATCH", cookie: admin, body: { providerAnime: embed.id, audioPreference: "original" } });
    await tab.goto(playAnime);
    const episodeFrame = tab.frameLocator('iframe[src="https://example.net/owned/test-episode"]');
    await episodeFrame.getByRole("button", { name: "Play test video" }).click();
    await episodeFrame.locator('body[data-playing="true"]').waitFor({ timeout: 10000 });
    console.log("A provider-specific anime episode mapping played the controlled silent video in a Strict iframe.");

    await request("/api/auth", { method: "PATCH", cookie: admin, body: { providerAnime: anilist.id, audioPreference: "dub" } });
    await tab.goto(`${base}/play/tv/${confirmedAnime.id}/2/1`);
    await tab.locator('iframe[src="https://example.net/anime/76543/13/dub"]').waitFor();
    await tab.getByRole("link", { name: "Next Episode" }).click();
    await tab.locator('iframe[src="https://example.net/anime/76543/14/dub"]').waitFor();
    await tab.getByRole("link", { name: "Previous Episode" }).click();
    await tab.locator('iframe[src="https://example.net/anime/76543/13/dub"]').waitFor();
    await request(`/api/providers/${regular.id}`, { method: "PATCH", cookie: admin, body: { animeEnabled: false } });
    await request(`/api/providers/${tmdb.id}`, { method: "PATCH", cookie: admin, body: { enabled: false } });
    await tab.goto(`${base}/play/tv/${ambiguousAnime.id}/1/2`);
    await tab.getByRole("heading", { name: "Anime Source Resolution Failed" }).waitFor();
    assert.ok(await tab.getByRole("list", { name: "Source resolution errors" }).getByText(/Multiple AniList entries match/).count() >= 1);
    assert.equal(await tab.locator("iframe").count(), 0);
    const candidates = tab.getByRole("region", { name: "AniList candidates" });
    assert.deepEqual(await candidates.getByRole("link").evaluateAll(links => links.map(link => link.href)), ["https://anilist.co/anime/76543", "https://anilist.co/anime/76544"]);
    await candidates.getByRole("button", { name: "Review AniList 76544" }).click();
    await candidates.getByLabel("Absolute episode at TMDB season start").fill("20");
    await candidates.getByRole("button", { name: "Confirm AniList 76544" }).click();
    await tab.locator('iframe[src="https://example.net/anime/76544/21/dub"]').waitFor();
    await tab.goto(`${base}/play/tv/${ambiguousAnime.id}/1/1`);
    await tab.locator('iframe[src="https://example.net/anime/76544/20/dub"]').waitFor();
    const savedRelease = await (await request("/api/providers/anime-mappings", { cookie: admin })).json();
    assert.equal(savedRelease.releases.find(item => item.tmdbId === ambiguousAnime.id).anilistId, 76544);
    const db = new DatabaseSync(dbPath, { readOnly: true });
    assert.equal(db.prepare("SELECT expires_at FROM anime_confirmed_mappings WHERE tmdb_id=? AND confirmed_by_admin=1").get(ambiguousAnime.id).expires_at, null);
    db.close();
    console.log("Browser candidate review required confirmation and persisted the chosen release for another episode.");
    if (process.env.CINEMA_TEST_LIVE_VIDEO === "true") {
      await request("/api/providers", { method: "POST", cookie: admin, status: 201, body: { name: "W3C test clip", baseUrl: "https://media.w3.org", movieTemplate: "https://media.w3.org/2010/05/sintel/trailer.mp4?tmdbId={tmdbId}", tvTemplate: null, playbackMode: "video", enabled: true, isDefault: true } });
      await tab.setViewportSize({ width: 1440, height: 900 });
      await tab.goto(`${base}/play/movie/${movie.id}`);
      await tab.getByRole("button", { name: "Start Playback" }).click();
      await tab.waitForFunction(() => document.querySelector("video")?.currentTime > 0.5, undefined, { timeout: 25000 });
      await tab.getByLabel("Subtitle File").setInputFiles({ name: "fixture.srt", mimeType: "text/plain", buffer: Buffer.from("1\n00:00:00,000 --> 00:00:05,000\nAuthorized test subtitle\n") });
      await tab.waitForFunction(() => Array.from(document.querySelector("video").textTracks).some(track => track.cues?.length), undefined, { timeout: 10000 });
      const saved = tab.waitForResponse(response => response.url().endsWith("/api/progress") && response.request().method() === "PUT");
      await tab.locator("video").evaluate(element => element.pause());
      assert.equal((await saved).status(), 200);
      await tab.screenshot({ path: join(directory, "player-1440.png") });
      console.log("Browser-direct W3C video playback and SRT conversion passed.");
      await request("/api/providers", { method: "POST", cookie: admin, status: 201, body: { name: "HLS test clip", baseUrl: "https://test-streams.mux.dev", movieTemplate: null, tvTemplate: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8?tmdbId={tmdbId}&season={season}&episode={episode}", playbackMode: "hls", enabled: true, isDefault: true } });
      await tab.goto(`${base}/play/tv/${tv.id}/1/2`);
      await tab.getByRole("button", { name: "Start Playback" }).click();
      await tab.waitForFunction(() => document.querySelector("video")?.currentTime > 1, undefined, { timeout: 25000 });
      await tab.screenshot({ path: join(directory, "hls-before-selection.png") });
      const quality = tab.getByRole("combobox", { name: "Quality", exact: true });
      await quality.waitFor();
      assert.ok(await quality.locator("option").count() > 2);
      await quality.selectOption({ index: 1 });
      await tab.screenshot({ path: join(directory, "hls-1440.png") });
      console.log("Browser-direct HLS playback and rendition selection passed.");
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(reactWarnings, []);
    console.log(development ? "Development-mode Chrome playback and navigation passed without React hook warnings." : `Responsive browser checks passed; screenshots: ${directory}`);
  } finally { await browser.close(); }
}

try {
  for (let attempt = 0; ; attempt++) {
    if (child.exitCode !== null || attempt > 80) throw new Error("Test server did not start");
    try { const response = await fetch(`${base}/api/health/ping`); if (response.ok) break; } catch { /* wait for startup */ }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  await request("/", { status: 307 });
  await request("/api/providers", { status: 401 });
  await request("/api/tmdb/search?q=Fixture", { status: 401 });
  const admin = await signIn("test-admin", password);
  await checkHttpsIngress();
  seedMetadata();
  const seeded = await (await request("/api/providers/management", { cookie: admin })).json();
  assert.ok(seeded.providers.every(provider => !provider.enabled && provider.iframeProfile === "strict"));
  const provider = { name: "QA source", baseUrl: "https://example.com", movieTemplate: "https://example.com/video/{tmdbId}", tvTemplate: "https://example.com/tv/{tmdbId}/{season}/{episode}", enabled: true, isDefault: true, playbackMode: "embed", animeEnabled: true };
  await request("/api/providers", { cookie: admin, method: "POST", body: { ...provider, baseUrl: "https://unapproved.example.com", movieTemplate: "https://unapproved.example.com/video/{tmdbId}", tvTemplate: null }, status: 403 });
  await request("/api/providers", { cookie: admin, method: "POST", body: provider, origin: "https://evil.example", status: 403 });
  const regular = await createProvider(admin, provider);
  const stream = await (await request("/api/streams/tv/1399/1/2", { cookie: admin })).json();
  assert.equal(stream.url, "https://example.com/tv/1399/1/2");
  const viewerPassword = randomBytes(16).toString("hex");
  await request("/api/auth", { cookie: admin, method: "PUT", body: { username: "test-viewer", password: viewerPassword }, status: 201 });
  const viewer = await signIn("test-viewer", viewerPassword);
  await request("/api/providers/management", { cookie: viewer, status: 403 });
  await checkProviderProfiles(admin, viewer, provider, regular);
  const home = await (await request("/api/home", { cookie: admin })).json();
  assert.equal(home.unavailable, false);
  assert.ok(home.collections.featured.length >= 3 && home.collections.anime.length && home.collections.korean.length);
  assert.equal((await (await request("/api/tmdb/search?q=Fixture", { cookie: admin })).json()).results.length, 3);
  assert.equal((await (await request("/api/discover?category=movies&type=movie&genre=18&year=2025", { cookie: admin })).json()).results[0].id, movie.id);
  await request("/api/discover?category=movies&type=movie&year=abc", { cookie: admin, status: 400 });
  assert.equal((await (await request(`/api/tmdb/movie/${movie.id}`, { cookie: admin })).json()).title, movie.title);
  assert.equal((await (await request(`/api/tmdb/tv/${tv.id}/season/1`, { cookie: admin })).json()).episodes.length, 2);
  await request(`/api/watchlist/movie/${movie.id}`, { method: "PUT", cookie: admin });
  assert.equal((await (await request("/api/watchlist", { cookie: admin })).json()).results.length, 1);
  assert.equal((await (await request("/api/watchlist", { cookie: viewer })).json()).results.length, 0);
  await request(`/api/library/favorite?type=movie&id=${movie.id}`, { method: "PUT", cookie: admin });
  await request(`/api/recently-played/tv/${tv.id}`, { method: "PUT", cookie: admin });
  await request("/api/progress", { method: "PUT", cookie: admin, body: { type: "tv", id: tv.id, season: 1, episode: 1, position: 120, duration: 2700, watched: false } });
  assert.equal((await (await request("/api/progress", { cookie: admin })).json()).results[0].position, 120);
  assert.deepEqual((await (await request("/api/progress", { cookie: viewer })).json()).results, []);
  await request("/api/progress", { method: "PUT", cookie: admin, body: { type: "tv", id: tv.id, season: 1, episode: 1, position: 0, duration: 0, watched: true } });
  assert.equal((await (await request("/api/progress", { cookie: admin })).json()).results[0].watched, 1);
  await request("/api/auth", { method: "PATCH", cookie: admin, body: { subtitleLanguage: "fil" } });
  assert.equal((await (await request("/api/auth", { cookie: admin })).json()).preferences.subtitleLanguage, "fil");
  const animeProviders = await checkAnimeMappings(admin, viewer, regular);
  await request("/api/auth", { method: "DELETE", cookie: viewer });
  await request("/api/auth", { cookie: viewer, status: 401 });
  console.log("Integration tests passed: auth, provider authorization, discovery, details, episodes, account isolation, favorites, history, progress, preferences.");
  if (process.env.CINEMA_TEST_LIVE_ANIME === "true") {
    const response = await fetch(`${base}/api/anilist`, { headers: { Cookie: admin } });
    if (response.ok) {
      const data = await response.json();
      assert.ok(Array.isArray(data.results) && data.results.length > 0);
      assert.ok(data.results.every(item => Number.isSafeInteger(item.id) && item.title?.romaji));
      console.log(`Live AniList schedule returned ${data.results.length} anime records.`);
    } else console.log(`Live AniList schedule unavailable (HTTP ${response.status}); the optional schedule is hidden gracefully.`);
  }
  await browserCheck(admin, regular, animeProviders);
  if (process.env.CINEMA_TEST_MEASURE === "true" && process.platform === "win32") {
    const sample = () => JSON.parse(execFileSync("powershell.exe", ["-NoProfile", "-Command", `Get-Process -Id ${child.pid} | Select-Object CPU,WorkingSet64,PrivateMemorySize64 | ConvertTo-Json -Compress`], { encoding: "utf8" }));
    const before = sample();
    const start = Date.now();
    await new Promise(resolve => setTimeout(resolve, 5000));
    const after = sample();
    console.log(`Local Windows production server idle after QA: working set ${(after.WorkingSet64 / 1024 ** 2).toFixed(1)} MiB, private memory ${(after.PrivateMemorySize64 / 1024 ** 2).toFixed(1)} MiB, CPU ${((after.CPU - before.CPU) / ((Date.now() - start) / 1000) * 100).toFixed(2)}% of one logical core over five seconds.`);
  }
} catch (error) {
  console.error(output.slice(-8000).replaceAll(password, "[QA password]"));
  throw error;
} finally { child.kill(); }
