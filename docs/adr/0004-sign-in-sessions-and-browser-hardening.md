---
status: accepted
---

# Sign-in, sessions and browser hardening

Club members won't keep a password for an app they open now and then. The mechanism, and the file each part lives in, is in `docs/architecture.md`, "Authentication".

## Decision

**Sign-in**

- **A link by email, and no password.** The sender sits behind one interface, so another transport is a new class.
- **Opening the link redeems nothing.** Mail scanners follow links, and would use up a single-use token. The link opens a page whose button redeems it with a POST.
- **The email carries a code too,** for an app on an iPhone's Home Screen, which the link doesn't open in (owner, 2026-12-22, #630). A code short enough to type could be guessed, so it works only in the browser that asked, which holds a secret in an HttpOnly cookie, and only for a few tries. The link and the code use each other up.
- **A User is created when a link is redeemed,** not when one is asked for, so an address nobody answers for never becomes an account.
- **Asking for a link is limited** per client, across all clients, and per address, in that order. The answer never says whether the address is known. The first two are kept in memory, which is enough at one replica (ADR-0019); the third counts the links an address still holds.
- **The client is the browser's address as the BFF saw it,** passed to the API in one header. The API is reachable only by the BFF, so nothing else can set it.

**Sessions**

- **Opaque, revocable tokens, not JWTs.** There is no signing key, and logging out is a row update that takes effect at once.
- **Links and sessions are stored only as hashes,** so a leaked database holds nothing to redeem. A code is hashed with its browser's secret, since a hash of so few digits could be reversed.
- **The browser holds an HttpOnly cookie** and never a credential it can read. Only the BFF sends the session to the API.
- **`PUBLIC_BASE_URL` decides the public address,** and whether it is https decides the cookie's `Secure` flag and `__Host-` prefix. Never `NODE_ENV`: every image runs as production, also over http on the compose network.

**The browser**

- **A nonce-based Content-Security-Policy** with `strict-dynamic`, as Next.js's guide sets out. A nonce is per request, so every page renders per request.
- **An id is a UUID before it goes into an API path,** so nothing from a form or a URL can change which route is called.
- The headers and their reasons are in `web/src/lib/security-headers.ts` and `web/src/proxy.ts`.

## Turned down

- **SMS or WhatsApp as the transport.** A paid integration with nothing over email. WhatsApp's use at clubs is a notifications matter (ADR-0040).
- **"Sign in with ClubSpark".** It offers no OpenID Connect or OAuth for third parties. Worth another look only if ClubSpark or the LTA offers a partner route.
- **JWT sessions.** A signing key to manage, and a logout that waits for the token to expire.

## Consequences

- A second way in (OAuth or OpenID Connect) adds a provider beside the link without changing what a User is: `Domain/ExternalLogin.cs` is its place.
- Before the API runs more than one replica, the limits need a shared store.
