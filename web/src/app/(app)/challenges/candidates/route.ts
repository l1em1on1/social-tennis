import type { NextRequest } from "next/server";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";

// The Club's members, for one of them alone: never cached.
export const dynamic = "force-dynamic";

/** For the boxes of a page already open (`components/challenge-player-pick.tsx`), as a name is typed. */
export async function GET({ nextUrl: { searchParams } }: NextRequest): Promise<Response> {
  const headers = { "Cache-Control": "private, no-store" };
  const [clubId, playerId, q] = ["club", "player", "q"].map((name) => searchParams.get(name) ?? "");
  if (!isId(clubId) || !isId(playerId)) return new Response(null, { status: 404, headers });
  const api = await apiWithSession();
  const { data, response } = await api.GET("/clubs/{clubId}/players/{playerId}/challenge-candidates", {
    params: { path: { clubId, playerId }, query: { q } },
  });
  return data ? Response.json(data.candidates, { headers }) : new Response(null, { status: response.status, headers });
}
