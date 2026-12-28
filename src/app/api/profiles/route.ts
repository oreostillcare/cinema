import { profiles, addProfile, editProfile, archiveProfile } from "@/lib/server/profiles";
import { providerHandler, readBody } from "@/lib/server/providers/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export function GET() {
  try { return Response.json({ profiles: profiles() }, { headers: { "Cache-Control": "no-store" } }); }
  catch { return Response.json({error:"Profiles are unavailable. Try again."},{status:503,headers:{"Cache-Control":"no-store"}}); }
}
export const POST = providerHandler(async request => ({ profiles: addProfile(await readBody(request)) }), true, 201);
export const PATCH = providerHandler(async request => ({ profiles: editProfile(await readBody(request)) }), true);
export const DELETE = providerHandler(async request => ({ profiles: archiveProfile(await readBody(request)) }), true);
