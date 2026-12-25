import "server-only";
import { cookies } from "next/headers";
import type { components } from "@/lib/api/schema";
import { cookieOptions, signInRequestsCookie } from "@/lib/session";

/** As many as the API tries a code against (`SignInCodes.MaxRequests`). */
const MAX_REQUESTS = 10;

/**
 * The keys this browser was given for the sign-in emails it asked for lately, the newest first. An emailed code works
 * only with its own (ADR-0004). Several, because the API answers alike when it sends no email, to an address with its
 * quota of links: the newest key may be for none, and the code the member has for an earlier one.
 */
export async function signInRequestKeys(): Promise<string[]> {
  const kept = (await cookies()).get(signInRequestsCookie())?.value;
  // The API's keys are base64url, which has no ".".
  return kept ? kept.split(".") : [];
}

/** Keeps the key as long as its code lasts, so the page still asks for the code if the phone closed the app meanwhile. */
export async function keepSignInRequest({ requestKey, expiresAt }: components["schemas"]["MagicLinkResponse"]): Promise<void> {
  const keys = [requestKey, ...(await signInRequestKeys())].slice(0, MAX_REQUESTS);
  (await cookies()).set(signInRequestsCookie(), keys.join("."), { ...cookieOptions(), expires: new Date(expiresAt) });
}
