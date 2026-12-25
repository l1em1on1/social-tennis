/**
 * A Club join link's code: 22 base64url characters, as the
 * API makes them. A code from the URL or a form is checked before it goes
 * into a link, a redirect or an API path, so nothing else rides along.
 */
const JOIN_CODE = /^[A-Za-z0-9_-]{22}$/;

/** Whether this looks like a Club's join code. Only the API knows whether it's one. */
export const isJoinCode = (value: unknown): value is string => typeof value === "string" && JOIN_CODE.test(value);

/** The address of a Club's join link, within the app. */
export const joinPath = (code: string) => `/join/${code}` as const;

/** Where a name form is, so a refused name is reported there: Home, Profiles, or a join link's page. */
export type NameFormPage = "/" | "/profiles" | `/join/${string}`;

/**
 * The join link a page request is for, set by the proxy, so a page that
 * finds the session revoked can send the visitor to sign in with its code.
 */
export const JOIN_CODE_HEADER = "x-join-code";

/** The join code in the address of a join link; none for any other page. */
export function joinCodeIn(pathname: string): string | undefined {
  const code = /^\/join\/([^/]+)\/?$/.exec(pathname)?.[1];
  return isJoinCode(code) ? code : undefined;
}

/** Where to sign in: from a join link, with its code, so the emailed sign-in link brings the visitor back. */
export const loginPath = (code?: string | null): string => (isJoinCode(code) ? `/login?join=${code}` : "/login");
