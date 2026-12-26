import "server-only";
import { headers } from "next/headers";
import { JOIN_CODE_HEADER, loginPath } from "@/lib/join";

/**
 * With the code of the Club join link it was on, if any, so the emailed sign-in
 * link brings the visitor back to it.
 */
export const signInPath = async (): Promise<string> => loginPath((await headers()).get(JOIN_CODE_HEADER));
