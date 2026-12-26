/**
 * `.storybook/preview.tsx` registers this in place of `@/lib/api/server`, so
 * the real module (the session cookie, `process.env.API_URL`) never loads in a
 * story (Storybook docs, "Mock files").
 */
import { fn } from "storybook/test";
// By the alias: Storybook loads this file as the real module, so a relative import would resolve from src/lib/api/.
import { scriptedClient } from "@/lib/api/__mocks__/scripted";

export const apiWithSession = fn(async () => scriptedClient).mockName("apiWithSession");
