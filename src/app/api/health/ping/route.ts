import { getDatabase } from "@/lib/server/db/connection";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export function GET() {
  try {
    getDatabase().prepare("SELECT 1").get();
    return Response.json({ pong: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ pong: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
