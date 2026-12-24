import { NextResponse, type NextRequest } from "next/server";
import { findSession, SESSION_COOKIE } from "@/lib/server/auth";
import { approvedFrameOrigins, approvedOrigins } from "@/lib/server/providers/allowlist";

export function proxy(request: NextRequest) {
  const login = request.nextUrl.pathname === "/login";
  const user = findSession(request.cookies.get(SESSION_COOKIE)?.value ?? "");
  if (!user && !login) return NextResponse.redirect(new URL("/login", request.url));
  if (user && login) return NextResponse.redirect(new URL("/", request.url));
  const response = NextResponse.next();
  const origins = [...approvedOrigins()].join(" ");
  const frameOrigins = approvedFrameOrigins(request).join(" ") || "'none'";
  const development = process.env.NODE_ENV === "development";
  response.headers.set("Content-Security-Policy", [
    "default-src 'self'", "base-uri 'self'", "object-src 'none'", "form-action 'self'", "frame-ancestors 'none'",
    `script-src 'self' 'unsafe-inline'${development ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'", "font-src 'self'", "img-src 'self' https: data: blob:",
    `frame-src ${frameOrigins}`,
    `media-src 'self' blob: ${origins}`, `connect-src 'self' ${origins}${development ? " ws: wss:" : ""}`,
    "worker-src 'self' blob:",
  ].join("; "));
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = { matcher: ["/((?!api/|_next/|favicon.png|.*\\.(?:png|svg|ico|woff2|jpg|webp)$).*)"] };
