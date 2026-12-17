import type { NextConfig } from "next";

/**
 * Security headers that are the same on every response, static files included.
 * The Content-Security-Policy and HSTS vary per request and are set in
 * src/proxy.ts.
 */
const staticSecurityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Nothing about a page's address leaves the site. The sign-in page sets
  // no-referrer as well: its address is the credential until submitted.
  { key: "Referrer-Policy", value: "same-origin" },
  // For browsers without CSP frame-ancestors.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
];

const nextConfig: NextConfig = {
  // Self-contained server bundle for the Docker runtime image (web/Dockerfile).
  output: "standalone",

  poweredByHeader: false,

  experimental: {
    serverActions: {
      // A Club's Past results spreadsheet is the one action that sends a file. Next refuses a body over 1 MB
      // (the default) before the action runs, so a file just over the API's own cap (PastResultsWorkbook.MaxBytes,
      // 1,000,000 bytes) would get Next's error page, not the page's notice. Twice that reaches the action and the
      // API's refusal; the API's cap is the real one. A file over 2 MB still gets Next's error page: the form's hint
      // gives the 1 MB limit before anyone picks a file, and a larger limit would only let bigger bodies in to refuse.
      // Next's docs, "serverActions", "bodySizeLimit": the limit counts the multipart overhead too, and is
      // experimental config.
      bodySizeLimit: "2mb",
    },
  },

  async headers() {
    return [{ source: "/:path*", headers: staticSecurityHeaders }];
  },
};

export default nextConfig;
