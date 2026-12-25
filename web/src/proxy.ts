import { NextResponse, type NextRequest } from "next/server";
import { JOIN_CODE_HEADER, joinCodeIn, loginPath } from "@/lib/join";
import { STRICT_TRANSPORT_SECURITY, contentSecurityPolicy, newNonce } from "@/lib/security-headers";
import { publicUrl, secureCookies, sessionCookie } from "@/lib/session";

/** Paths an anonymous visitor may open: the auth surface, the health check and the privacy notice. */
const PUBLIC_PATH = /^\/(login|auth\/verify|health|privacy)(\/|$)/;

/**
 * Runs on every page request (Next 16's proxy convention, the renamed
 * middleware). Two jobs:
 *
 * 1. Security headers: a fresh CSP nonce per request, set on the request
 *    so Next puts it on its own scripts while rendering, and on the response
 *    with the policy. HSTS when served over https. The static headers are in
 *    next.config.ts.
 * 2. Route gate: anonymous visitors are redirected to /login everywhere except
 *    the auth surface, /health and the privacy notice. Presence-only check:
 *    session validity is enforced by the API on every call, and pages redirect
 *    on 401. So a save from a page left open past the session's end goes on to
 *    its server action, which the API's 401 sends to sign in: redirected here,
 *    the browser would post it to /login, which has no such action, and the
 *    person would be left where they were.
 */
export function proxy(request: NextRequest): NextResponse {
  const https = secureCookies();
  const nonce = newNonce();
  // The one place the app asks what it runs as: React's tools in `next dev`
  // need `eval`, and a build fixes this to false (Next docs, "Content Security Policy").
  // eslint-disable-next-line no-restricted-syntax -- a runtime setting could weaken the policy in production
  const csp = contentSecurityPolicy(nonce, { https, dev: process.env.NODE_ENV === "development" });

  // Next's client calls a server action by a POST to its page (Next docs, "Proxy", "Execution order"), marked with a
  // header the docs don't name: `ACTION_HEADER` in Next's `client/components/app-router-headers`.
  const save = request.method === "POST" && request.headers.has("next-action");

  let response: NextResponse;
  if (!PUBLIC_PATH.test(request.nextUrl.pathname) && !save && !request.cookies.get(sessionCookie())) {
    // From a Club join link, with its code, so the emailed sign-in link brings them back to it.
    response = new NextResponse(null, { status: 307, headers: { Location: publicUrl(loginPath(joinCodeIn(request.nextUrl.pathname))) } });
  } else {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-nonce", nonce);
    // The join link this request is for, if any, for a page that finds the session revoked.
    requestHeaders.delete(JOIN_CODE_HEADER);
    const join = joinCodeIn(request.nextUrl.pathname);
    if (join) {
      requestHeaders.set(JOIN_CODE_HEADER, join);
    }
    requestHeaders.set("Content-Security-Policy", csp);
    response = NextResponse.next({ request: { headers: requestHeaders } });
  }

  response.headers.set("Content-Security-Policy", csp);
  if (https) {
    response.headers.set("Strict-Transport-Security", STRICT_TRANSPORT_SECURITY);
  }
  return response;
}

export const config = {
  // Everything but static files (the icons, the manifest and the service worker among them), which carry no inline script and get next.config.ts's
  // static headers. Prefetches still pass through: the route gate must see them.
  matcher: ["/((?!_next/static|_next/image|icon.svg|apple-icon.png|icons/|sw.js|manifest.webmanifest).*)"],
};
