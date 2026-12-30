import { NextRequest, NextResponse } from "next/server";
import { readSessionCookieValue, verifySessionToken } from "@/lib/auth";

const PUBLIC_PATHS = [
  "/login",
  "/api/auth/",
  "/api/v1/",
  "/api/mcp",
  "/api/analytics/ingest",
  "/api/tickets/ingest",
  "/_next/",
  "/favicon",
  "/asha-logo",
  "/apple-touch-icon.png",
  "/logo-512.png",
];

const NO_CACHE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Cookie",
};

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (PUBLIC_PATHS.some((prefix) => pathname.startsWith(prefix))) {
    return NextResponse.next();
  }

  const token = readSessionCookieValue(req.cookies);
  const session = await verifySessionToken(token);

  if (!session) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401, headers: NO_CACHE_HEADERS }
      );
    }
    const loginUrl = new URL("/login", req.url);
    return NextResponse.redirect(loginUrl, {
      status: 307,
      headers: NO_CACHE_HEADERS,
    });
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
