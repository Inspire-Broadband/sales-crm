import { NextResponse } from "next/server";
import { auth } from "@/auth";

/**
 * Route protection gate.
 *
 * Next.js 16 renamed the `middleware.ts` file convention to `proxy.ts`
 * (same runtime behavior, same execution point — see
 * node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md);
 * this is that file, not the older `middleware.ts`.
 *
 * This only performs the *optimistic*, cookie-only "is there a valid
 * session" check — per Next's own auth guide it should not be the only
 * line of defense, and it deliberately does NOT touch the database (a
 * `mustChangePassword` check needs a fresh read, which happens instead in
 * the `(protected)` route group's layout, alongside the rest of app's
 * data-access checks).
 *
 * Unauthenticated requests to any route other than the ones excluded by
 * `config.matcher` below are redirected to `/login`.
 */
export default auth((req) => {
  if (!req.auth) {
    const loginUrl = req.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("callbackUrl", req.nextUrl.pathname);
    return NextResponse.redirect(loginUrl);
  }
});

export const config = {
  matcher: [
    // Everything except: the login page itself, NextAuth's own API routes
    // (must stay reachable while signed out, or sign-in can never
    // complete), and Next's static/image asset routes.
    "/((?!login|api/auth|_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)",
  ],
};
