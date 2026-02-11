import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Holding-page middleware.
 * Redirects all routes to /holding while the app is in pre-launch mode.
 *
 * To disable: delete this file or set NEXT_PUBLIC_LIVE=true in your env.
 */
export function middleware(request: NextRequest) {
  // Bypass when explicitly launched
  if (process.env.NEXT_PUBLIC_LIVE === "true") {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;

  // Allow the holding page itself, static assets, API routes, and Next internals
  if (
    pathname === "/holding" ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/favicon") ||
    pathname.match(/\.(ico|png|jpg|jpeg|svg|webp|gif|woff2?|ttf|css|js|map)$/)
  ) {
    return NextResponse.next();
  }

  // Redirect everything else to the holding page
  const url = request.nextUrl.clone();
  url.pathname = "/holding";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    // Match all paths except Next.js internals and static files
    "/((?!_next/static|_next/image).*)",
  ],
};
