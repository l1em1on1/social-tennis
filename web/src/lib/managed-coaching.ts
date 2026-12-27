import "server-only";
import { notFound } from "next/navigation";
import { apiWithSession } from "@/lib/api/server";
import type { components } from "@/lib/api/schema";
import { isId } from "@/lib/ids";
import { managedClubs } from "@/lib/managed-clubs";
import { getViewer } from "@/lib/viewer";

type Schemas = components["schemas"];

/** For a page of a Club's coaching: not found for anyone who doesn't manage it. */
export async function managedCoaching(
  clubId: string,
): Promise<{ club: Schemas["ClubSummary"]; coaching: Schemas["GetClubCoachingResponse"] }> {
  if (!isId(clubId)) {
    notFound();
  }
  const api = await apiWithSession();
  const [viewer, clubs, { data: coaching }] = await Promise.all([
    getViewer(),
    managedClubs(),
    api.GET("/clubs/{clubId}/coaching", { params: { path: { clubId } } }),
  ]);
  const club = clubs.find(({ id }) => id === clubId);
  if (!viewer.manages || !club?.canManageCoaching) {
    notFound();
  }
  if (!coaching) {
    throw new Error(`GET /clubs/${clubId}/coaching failed`);
  }
  return { club, coaching };
}
