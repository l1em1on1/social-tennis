// The API's PushChannel writes the message: { title, path, tag }.

// A new version takes over at once: it keeps no state an open page could depend on.
self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("push", (event) => {
  const { title, path, tag } = event.data.json();
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, {
        icon: "/icons/icon-192.png",
        // Later news of the same thing takes the place of the one before, and still makes itself heard.
        tag: tag ?? path ?? "/",
        renotify: true,
        data: { path: path ?? "/" },
      }),
      // What's open was read before this news, its bell included: push-device-keeper.tsx reads it again.
      self.clients
        .matchAll({ type: "window", includeUncontrolled: true })
        .then((windows) => windows.forEach((one) => one.postMessage("refresh"))),
    ]),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data.path, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((one) => one.url === url);
      if (!open) return self.clients.openWindow(url);
      // The page was read before this news: push-device-keeper.tsx reads it again.
      open.postMessage("refresh");
      return open.focus();
    }),
  );
});

// The app sleeps when nobody's using it (ADR-0019) and takes up to a minute to wake, which is longer than some browsers
// wait before showing an error of their own. An awake app starts to answer well within this.
const SLOW_MS = 6_000;

// What the ingress answers for an app that isn't up. A 500 is the app's own, and shown.
const NOT_UP = [502, 503, 504];

// /health has just answered the waiting page. The page it opens next is waited for, however long it takes, and shown
// whatever it says: otherwise one that stays slow, or keeps failing, would go round for ever.
let awake = false;

self.addEventListener("fetch", (event) => {
  const { request } = event;
  // Opening a page: a form without script posts, and is never sent twice.
  if (request.mode === "navigate" && request.method === "GET") {
    event.respondWith(awake ? fetch(request) : openPage(request));
    awake = false;
  } else if (new URL(request.url).pathname === "/health") {
    event.respondWith(askHealth(request));
  }
});

async function askHealth(request) {
  const response = await fetch(request);
  awake = response.ok;
  return response;
}

async function openPage(request) {
  const slow = new Promise((resolve) => setTimeout(resolve, SLOW_MS));
  try {
    const response = await Promise.race([fetch(request), slow]);
    return response && !NOT_UP.includes(response.status) ? response : wakingPage();
  } catch {
    return wakingPage();
  }
}

// The page asks /health, which wakes the API too, until it's well, then opens the address again. It stands alone, since
// nothing can be fetched for it: its colours are globals.css's.
function wakingPage() {
  const html = `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Hits &amp; Giggles</title>
<style>
  :root { color-scheme: light dark; --bg: #e6f0fa; --fg: #0a3a73; --button: #0b57a8; }
  @media (prefers-color-scheme: dark) { :root { --bg: #071426; --fg: #dbe9f9; --button: #0b57a8; } }
  body { margin: 0; min-height: 100dvh; display: grid; place-content: center; justify-items: center; gap: 1rem; padding: 1rem;
    box-sizing: border-box; background: var(--bg); color: var(--fg); font: 1rem/1.5 system-ui, sans-serif; text-align: center; }
  h1, p { margin: 0; }
  h1 { font-size: 1.5rem; }
  p { max-width: 22rem; }
  svg { width: 2rem; animation: spin 1s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { svg { animation: none; } }
  button { min-height: 2.75rem; padding: 0 1.5rem; border: 0; border-radius: 0.5rem; background: var(--button); color: #fff; font: inherit; font-weight: 600; }
  [hidden] { display: none; }
</style>
</head>
<body>
<h1>Hits &amp; Giggles</h1>
<svg id="spinner" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><circle cx="12" cy="12" r="9" opacity=".25"/><path d="M21 12a9 9 0 0 0-9-9"/></svg>
<p id="words" role="status">Just warming up. If nobody's been on for a while, it can take a minute.</p>
<button id="again" type="button" hidden>Try again</button>
<script>
  const words = document.getElementById("words");
  const warmingUp = words.textContent;
  const say = (text) => { if (words.textContent !== text) words.textContent = text; };
  const again = document.getElementById("again");
  again.addEventListener("click", () => location.reload());
  let giveUpAt = Date.now() + 120000;
  (async () => {
    while (Date.now() < giveUpAt) {
      if (navigator.onLine) say(warmingUp);
      else {
        say("You look to be offline. We'll open this once you're back.");
        giveUpAt = Date.now() + 120000;
      }
      try {
        const health = await fetch("/health", { cache: "no-store", signal: AbortSignal.timeout(30000) });
        if (health.ok) return location.reload();
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    document.getElementById("spinner").remove();
    say("We couldn't get through. Check you're online, then tap Try again.");
    again.hidden = false;
  })();
</script>
</body>
</html>`;
  return new Response(html, {
    status: 503,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy":
        "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    },
  });
}
