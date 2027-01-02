import { notFound } from "next/navigation";
import type { components } from "@/lib/api/schema";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";

/** Only its own Players see it: a 404 for anyone else, its Club's Managers included. */
export async function readChallenge(challengeId: string): Promise<components["schemas"]["GetChallengeResponse"]> {
  if (!isId(challengeId)) {
    notFound();
  }
  const api = await apiWithSession();
  const { data, response } = await api.GET("/challenges/{challengeId}", { params: { path: { challengeId } } });
  if (response.status === 404) {
    notFound();
  }
  if (!data) {
    throw new Error(`GET /challenges/${challengeId} failed with ${response.status}`);
  }
  return data;
}
