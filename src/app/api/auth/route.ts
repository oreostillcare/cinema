import { getDatabase } from "@/lib/server/db/connection";
import { createUser, invalidateSession, login, requireAdmin, requireUser, sessionCookie, validateCredentials } from "@/lib/server/auth";
import { readBody } from "@/lib/server/providers/http";
import { WindowLimiter } from "@/lib/server/providers/rateLimit";
import { requireSameOrigin } from "@/lib/server/requireSameOrigin";
import ServiceError from "@/lib/server/ServiceError";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const state = globalThis as typeof globalThis & { cinemaLoginLimiter?: WindowLimiter };
const attempts = state.cinemaLoginLimiter ??= new WindowLimiter(8, 60_000);
const headers = { "Cache-Control": "no-store" };

function failure(error: unknown) {
  const statuses: Record<string, number> = { VALIDATION_FAILED: 400, UNAUTHORIZED: 401, FORBIDDEN: 403, CONFLICT: 409, RATE_LIMITED: 429 };
  const status = error instanceof ServiceError ? statuses[error.code] ?? 500 : 500;
  return Response.json({ error: status === 500 ? "Account operation failed." : (error as Error).message }, { status, headers });
}

export function GET(request: Request) {
  try {
    const user = requireUser(request);
    const row = getDatabase().prepare("SELECT preferences FROM users WHERE id=?").get(user.id);
    return Response.json({ user, preferences: JSON.parse(String(row?.preferences ?? "{}")) }, { headers });
  }
  catch (error) { return failure(error); }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    if (!attempts.take()) throw new ServiceError("RATE_LIMITED", "Too many sign-in attempts. Try again in a minute.");
    const body = await readBody(request) as Record<string, unknown> | null;
    const { username, password } = validateCredentials(body?.username, body?.password);
    if (body?.rememberMe !== undefined && typeof body.rememberMe !== "boolean") throw ServiceError.validationFailed("Remember me must be a boolean.");
    const result = await login(username, password, body?.rememberMe === true);
    return Response.json({ user: result.user }, { headers: { ...headers, "Set-Cookie": sessionCookie(result.token, request, result.maxAge) } });
  } catch (error) { return failure(error); }
}

export async function PUT(request: Request) {
  try {
    requireSameOrigin(request);
    requireAdmin(request);
    const body = await readBody(request) as Record<string, unknown> | null;
    const { username, password } = validateCredentials(body?.username, body?.password);
    return Response.json({ user: await createUser(username, password) }, { status: 201, headers });
  } catch (error) { return failure(error); }
}

export function DELETE(request: Request) {
  try {
    requireSameOrigin(request);
    invalidateSession(request);
    return Response.json({ ok: true }, { headers: { ...headers, "Set-Cookie": sessionCookie("", request) } });
  } catch (error) { return failure(error); }
}

export async function PATCH(request: Request) {
  try {
    requireSameOrigin(request);
    const user = requireUser(request);
    const body = await readBody(request) as Record<string, unknown> | null;
    const existing = JSON.parse(String(getDatabase().prepare("SELECT preferences FROM users WHERE id=?").get(user.id)?.preferences ?? "{}"));
    if (!body || typeof body !== "object" || Array.isArray(body)) throw ServiceError.validationFailed("Invalid preference.");
    const validators: Record<string, (value: unknown) => boolean> = {
      subtitleLanguage: value => typeof value === "string" && ["off", "en", "fil"].includes(value),
      audioPreference: value => typeof value === "string" && ["original", "sub", "dub"].includes(value),
      subtitleSize: value => typeof value === "string" && ["small", "medium", "large"].includes(value),
      subtitleStyle: value => typeof value === "string" && ["standard", "contrast", "yellow"].includes(value),
      autoNext: value => typeof value === "boolean",
      providerMovie: value => typeof value === "string" && value.length <= 80,
      providerTv: value => typeof value === "string" && value.length <= 80,
      providerAnime: value => typeof value === "string" && value.length <= 80,
    };
    if (Object.entries(body).some(([key, value]) => !validators[key]?.(value))) throw ServiceError.validationFailed("Invalid preference.");
    const preferences = { ...existing, ...body };
    getDatabase().prepare("UPDATE users SET preferences=? WHERE id=?").run(JSON.stringify(preferences), user.id);
    return Response.json({ preferences }, { headers });
  } catch (error) { return failure(error); }
}
