import "server-only";
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { getDatabase } from "./db/connection";
import { transaction } from "./db/transactions";
import ServiceError from "./ServiceError";

export const SESSION_COOKIE = "cinema_session";
const SESSION_AGE = 7 * 24 * 60 * 60;
const REMEMBERED_SESSION_AGE = 30 * 24 * 60 * 60;
const USERNAME = /^[a-zA-Z0-9_.-]{3,32}$/;
export type User = { id: string; username: string; role: "admin" | "viewer" };

function derive(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (error, key) => error ? reject(error) : resolve(key));
  });
}

async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${(await derive(password, salt)).toString("hex")}`;
}

async function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  return timingSafeEqual(await derive(password, salt), Buffer.from(hash, "hex"));
}

export function validateCredentials(username: unknown, password: unknown) {
  if (typeof username !== "string" || !USERNAME.test(username) || typeof password !== "string" || password.length < 12 || password.length > 128) {
    throw ServiceError.validationFailed("Use a 3–32 character username and a 12–128 character password.");
  }
  return { username, password };
}

const digest = (value: string) => createHash("sha256").update(value).digest("hex");

export function sessionToken(request: Request) {
  return request.headers.get("cookie")?.split(";").map(value => value.trim()).find(value => value.startsWith(`${SESSION_COOKIE}=`))?.slice(SESSION_COOKIE.length + 1) ?? "";
}

export function findSession(token: string): User | null {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  return (getDatabase().prepare(`SELECT users.id, username, role FROM sessions JOIN users ON users.id=sessions.user_id
    WHERE token_hash=? AND expires_at>?`).get(digest(token), Date.now()) as User | undefined) ?? null;
}

export function requireUser(request: Request): User {
  const user = findSession(sessionToken(request));
  if (!user) throw ServiceError.unauthorized("Sign in to Cinema to continue.");
  return user;
}

export function requireAdmin(request: Request) {
  const user = requireUser(request);
  if (user.role !== "admin") throw ServiceError.forbidden("An administrator account is required.");
  return user;
}

export async function createUser(username: string, password: string) {
  const credentials = validateCredentials(username, password);
  const hash = await hashPassword(credentials.password);
  const db = getDatabase();
  const id = randomUUID();
  if (db.prepare("SELECT 1 FROM users WHERE username=?").get(username)) throw ServiceError.conflict("Username already exists.");
  db.prepare("INSERT INTO users(id,username,password_hash,role,created_at) VALUES(?,?,?,'viewer',?)").run(id, username, hash, Date.now());
  return { id, username, role: "viewer" };
}

async function bootstrapAdmin(username: string, password: string) {
  const db = getDatabase();
  if (db.prepare("SELECT 1 FROM users LIMIT 1").get()) return;
  const expectedUser = process.env.CINEMA_ADMIN_USER || "admin";
  const expectedPassword = process.env.CINEMA_ADMIN_PASSWORD;
  if (!expectedPassword || expectedPassword.length < 12 || expectedPassword.length > 128 || !USERNAME.test(expectedUser)) {
    throw ServiceError.forbidden("Cinema needs an administrator configured on the server.");
  }
  if (username.toLowerCase() !== expectedUser.toLowerCase() || !timingSafeEqual(Buffer.from(digest(password)), Buffer.from(digest(expectedPassword)))) return;
  const hash = await hashPassword(password);
  transaction(db, () => {
    if (db.prepare("SELECT 1 FROM users LIMIT 1").get()) return;
    const id = randomUUID();
    db.prepare("INSERT INTO users(id,username,password_hash,role,created_at) VALUES(?,?,?,'admin',?)").run(id, expectedUser, hash, Date.now());
    db.prepare("INSERT INTO user_library SELECT ?, 'watchlist', media_type, tmdb_id, title_json, added_at FROM watchlist").run(id);
    db.prepare("INSERT INTO user_library SELECT ?, 'history', media_type, tmdb_id, title_json, last_played_at FROM recently_played").run(id);
  }, "IMMEDIATE");
}

export async function login(username: string, password: string, rememberMe = false) {
  await bootstrapAdmin(username, password);
  const db = getDatabase();
  const record = db.prepare("SELECT id,username,role,password_hash FROM users WHERE username=?").get(username) as (User & { password_hash: string }) | undefined;
  // Perform equivalent password work when a username does not exist.
  const valid = await verifyPassword(password, record?.password_hash ?? `${"0".repeat(32)}:${"0".repeat(128)}`);
  if (!record || !valid) throw ServiceError.unauthorized("Invalid username or password.");
  const token = randomBytes(32).toString("hex");
  const maxAge = rememberMe ? REMEMBERED_SESSION_AGE : SESSION_AGE;
  db.prepare("DELETE FROM sessions WHERE expires_at<=?").run(Date.now());
  db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(digest(token), record.id, Date.now() + maxAge * 1000);
  return { token, maxAge, user: { id: record.id, username: record.username, role: record.role } };
}

export function invalidateSession(request: Request) {
  const token = sessionToken(request);
  if (token) getDatabase().prepare("DELETE FROM sessions WHERE token_hash=?").run(digest(token));
}

export function sessionCookie(token: string, request: Request, maxAge = SESSION_AGE) {
  const secure = process.env.CINEMA_SECURE_COOKIES === "true" || new URL(request.url).protocol === "https:";
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${token ? maxAge : 0}${secure ? "; Secure" : ""}`;
}
