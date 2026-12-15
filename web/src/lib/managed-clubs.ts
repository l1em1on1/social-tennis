import "server-only";
import { cache } from "react";
import { apiWithSession } from "@/lib/api/server";
import { getViewer } from "@/lib/viewer";

/**
 * The Clubs the caller runs or helps run, by name: every one of them for an Admin.
 *
 * Wrapped in React `cache`, as `getViewer` is: once per request, whoever asks. A page starts it beside `getViewer` and
 * its own reads, not after them (Next.js docs, "Parallel data fetching"), so it can't wait for the viewer to say who's
 * asking. When the API refuses it, the viewer says why: a session that has gone goes to sign in, as on any page, and
 * someone who manages nothing has no Clubs. Anything else throws, so the route's error boundary shows it.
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
