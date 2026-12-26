/**
 * As the API makes them. A code from the URL or a form is checked before it
 * goes into a link, a redirect or an API path.
 */
const JOIN_CODE = /^[A-Za-z0-9_-]{22}$/;

export const isJoinCode = (value: unknown): value is string => typeof value === "string" && JOIN_CODE.test(value);

export const joinPath = (code: string) => `/join/${code}` as const;

export type NameFormPage = "/" | "/profiles" | `/join/${string}`;

/**
 * Set by the proxy, so a page that finds the session revoked can send the
 * visitor to sign in with the link's code.
 */
export const JOIN_CODE_HEADER = "x-join-code";

export function joinCodeIn(pathname: string): string | undefined {
  const code = /^\/join\/([^/]+)\/?$/.exec(pathname)?.[1];
  return isJoinCode(code) ? code : undefined;
}

export const loginPath = (code?: string | null): string => (isJoinCode(code) ? `/login?join=${code}` : "/login");
