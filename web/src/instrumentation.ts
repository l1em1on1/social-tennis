/** The settings no request can be served without: where the API is, and the address people reach this app at. */
const REQUIRED = ["API_URL", "PUBLIC_BASE_URL"] as const;

/** Whether a setting is a full http or https address. */
const isWebAddress = (value: string): boolean => URL.canParse(value) && ["http:", "https:"].includes(new URL(value).protocol);

/**
 * Checks the settings as the server starts, so one that's missing or isn't a web address stops it there, by name,
 * and not at someone's first page. Next.js calls `register` once per server, before it takes a request (its docs,
 * "instrumentation.js"), and not in a build.
 */
export function register(): void {
  const wrong = REQUIRED.filter((name) => !isWebAddress(process.env[name] ?? ""));
  if (wrong.length === 0) return;

  const problem = `Set ${wrong.join(" and ")} to a full web address, such as http://localhost:3000. The server can't start without.`;
  // Next.js logs an error thrown here and keeps the process up, serving nothing (seen on 16.5). Exiting tells whatever
  // runs the container that it failed. Node only: the edge runtime has no process to end.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    console.error(problem);
    process.exit(1);
  }
  throw new Error(problem);
}
