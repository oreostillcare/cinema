import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, cpSync } from "node:fs";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

// This integration suite uses a disposable database with synthetic metadata.
// It exercises the built application without a TMDB key or an external video provider.
const directory = resolve(".test-build", `cinema-${Date.now()}`);
mkdirSync(directory, { recursive: true });
const dbPath = join(directory, "test.db");
const port = Number(process.env.CINEMA_TEST_PORT || 3012);
const base = `http://127.0.0.1:${port}`;
const password = randomBytes(20).toString("hex");
const standalone = process.env.CINEMA_TEST_STANDALONE === "true";
const serverDirectory = standalone ? resolve(".next/standalone") : process.cwd();
if (standalone) {
  cpSync("public", join(serverDirectory, "public"), { recursive: true });
  cpSync(".next/static", join(serverDirectory, ".next/static"), { recursive: true });
  cpSync("runtime", join(serverDirectory, "runtime"), { recursive: true });
}
const child = spawn(process.execPath, standalone ? ["server.js"] : ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], {
  cwd: serverDirectory,
  env: { ...process.env, PORT: String(port), HOSTNAME: "127.0.0.1", DATABASE_PATH: dbPath, TMDB_API_KEY: "", CINEMA_ADMIN_USER: "test-admin", CINEMA_ADMIN_PASSWORD: password, CINEMA_PROVIDER_DOMAINS: "example.com,media.w3.org,test-streams.mux.dev", CINEMA_SECURE_COOKIES: "false", IMDB_AUTO_REFRESH: "false" },
  stdio: ["ignore", "pipe", "pipe"],
});
let output = "";
child.stdout.on("data", chunk => { output += chunk; });
child.stderr.on("data", chunk => { output += chunk; });

async function request(path, { method = "GET", body, cookie, origin, status = 200 } = {}) {
  const response = await fetch(base + path, { method, redirect: "manual", headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}), ...(origin ? { Origin: origin } : {}) }, body: body ? JSON.stringify(body) : undefined });
  assert.equal(response.status, status, `${method} ${path}: ${response.status}`);
  return response;
}

async function signIn(username, secret) {
  const response = await request("/api/auth", { method: "POST", body: { username, password: secret } });
  const header = response.headers.get("set-cookie");
  assert.ok(header?.includes("HttpOnly") && header.includes("SameSite=Strict"));
  return header.split(";")[0];
}

const movie = { id: 550, title: "Fixture Film", media_type: "movie", release_date: "2025-01-02", poster_path: "/pB8BM7pdSp6B6Ih7QZ4DrQ3PmJK.jpg", backdrop_path: "/hZkgoQYus5vegHoetLkCJzb17zJ.jpg", overview: "A sample synopsis used for local interface verification.", vote_average: 8, vote_count: 100, genre_ids: [18], genres: [{ id: 18, name: "Drama" }], runtime: 120, credits: { cast: [] }, videos: { results: [] }, original_language: "en" };
const tv = { id: 1399, name: "Fixture Series", media_type: "tv", first_air_date: "2025-01-02", poster_path: "/1XS1oqL89opfnbLl8WnZY1O1uJx.jpg", backdrop_path: "/suopoADq0k8YZr4dQXcU6pToj6s.jpg", overview: "A television metadata fixture.", vote_average: 8.5, vote_count: 100, genre_ids: [18], genres: [{ id: 18, name: "Drama" }], number_of_seasons: 1, seasons: [{ id: 1, season_number: 1, name: "Season 1" }], credits: { cast: [] }, videos: { results: [] }, original_language: "en" };
const anime = { ...tv, id: 90001, name: "Fixture Anime", original_language: "ja", origin_country: ["JP"], genre_ids: [16], genres: [{ id: 16, name: "Animation" }] };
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
  for (const title of [tv, anime]) put(`/tv/${title.id}`, { append_to_response: "credits,videos,external_ids" }, title);
  put(`/tv/${tv.id}/season/1`, {}, { episodes: [{ id: 1001, episode_number: 1, name: "Pilot", runtime: 45 }, { id: 1002, episode_number: 2, name: "Second Episode", runtime: 45 }] });
  for (const title of [movie, tv, anime]) {
    put(`/${title.media_type}/${title.id}/images`, { include_image_language: "en,null" }, { logos: [] });
    put(`/${title.media_type}/${title.id}/recommendations`, {}, page([title === movie ? tv : movie]));
  }
  db.close();
}

async function browserCheck() {
  const executablePath = process.env.CINEMA_TEST_BROWSER;
  if (!executablePath) return;
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch({ executablePath, headless: true, args: ["--disable-dev-shm-usage"] });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const tab = await context.newPage();
    const errors = [];
    tab.on("pageerror", error => errors.push(error.message));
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
    if (process.env.CINEMA_TEST_LIVE_VIDEO === "true") {
      const admin = await signIn("test-admin", password);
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
    console.log(`Responsive browser checks passed; screenshots: ${directory}`);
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
  seedMetadata();
  const seeded = await (await request("/api/providers/management", { cookie: admin })).json();
  assert.ok(seeded.providers.every(provider => !provider.enabled));
  const provider = { name: "QA source", baseUrl: "https://example.com", movieTemplate: "https://example.com/video/{tmdbId}", tvTemplate: "https://example.com/tv/{tmdbId}/{season}/{episode}", enabled: true, isDefault: true, playbackMode: "embed", animeEnabled: true };
  await request("/api/providers", { cookie: admin, method: "POST", body: { ...provider, baseUrl: "https://unapproved.example.com", movieTemplate: "https://unapproved.example.com/video/{tmdbId}", tvTemplate: null }, status: 403 });
  await request("/api/providers", { cookie: admin, method: "POST", body: provider, origin: "https://evil.example", status: 403 });
  await request("/api/providers", { cookie: admin, method: "POST", body: provider, status: 201 });
  const stream = await (await request("/api/streams/tv/1399/1/2", { cookie: admin })).json();
  assert.equal(stream.url, "https://example.com/tv/1399/1/2");
  const viewerPassword = randomBytes(16).toString("hex");
  await request("/api/auth", { cookie: admin, method: "PUT", body: { username: "test-viewer", password: viewerPassword }, status: 201 });
  const viewer = await signIn("test-viewer", viewerPassword);
  await request("/api/providers/management", { cookie: viewer, status: 403 });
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
  await request("/api/auth", { method: "PATCH", cookie: admin, body: { subtitleLanguage: "fil", audioPreference: "sub" } });
  assert.equal((await (await request("/api/auth", { cookie: admin })).json()).preferences.subtitleLanguage, "fil");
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
  await browserCheck();
  if (process.env.CINEMA_TEST_MEASURE === "true" && process.platform === "win32") {
    const sample = () => JSON.parse(execFileSync("powershell.exe", ["-NoProfile", "-Command", `Get-Process -Id ${child.pid} | Select-Object CPU,WorkingSet64,PrivateMemorySize64 | ConvertTo-Json -Compress`], { encoding: "utf8" }));
    const before = sample();
    const start = Date.now();
    await new Promise(resolve => setTimeout(resolve, 5000));
    const after = sample();
    console.log(`Local Windows production server idle after QA: working set ${(after.WorkingSet64 / 1024 ** 2).toFixed(1)} MiB, private memory ${(after.PrivateMemorySize64 / 1024 ** 2).toFixed(1)} MiB, CPU ${((after.CPU - before.CPU) / ((Date.now() - start) / 1000) * 100).toFixed(2)}% of one logical core over five seconds.`);
  }
} catch (error) {
  console.error(output);
  throw error;
} finally { child.kill(); }
