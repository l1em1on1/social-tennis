/**
 * Storybook's stand-in for `@/lib/api/server` (#288, ADR-0042): `.storybook/preview.tsx` registers
 * `sb.mock("../src/lib/api/server.ts")`, so the real module (the session cookie, `process.env.API_URL`) never loads in
 * a story (Storybook docs, "Mock files"). The real server actions run, and call the scripted client.
 */
import { fn } from "storybook/test";
// By the alias: Storybook loads this file as the real module, so a relative import would resolve from src/lib/api/.
import { scriptedClient } from "@/lib/api/__mocks__/scripted";

/** A spy, so a story can see it was called, through `@/lib/api/server`. */
export const apiWithSession = fn(async () => scriptedClient).mockName("apiWithSession");
