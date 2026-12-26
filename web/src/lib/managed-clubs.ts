import "server-only";
import { cache } from "react";
import { apiWithSession } from "@/lib/api/server";
import { getViewer } from "@/lib/viewer";

/**
 * Every Club for an Admin.
 *
 * A page may start it beside `getViewer` and its own reads, so it can't wait
 * for the viewer to say who's asking. When the API refuses it, the viewer says
 * why: a session that has gone goes to sign in, and someone who manages nothing
 * has no Clubs.
 */
export const managedClubs = cache(async () => {
  const api = await apiWithSession();
  const { data } = await api.GET("/clubs");
  if (data) {
    return data.clubs;
  }
  const viewer = await getViewer();
  if (!viewer.manages) {
    return [];
  }
  throw new Error("GET /clubs failed");
});
