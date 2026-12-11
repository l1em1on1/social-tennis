import "server-only";
import { apiWithSession } from "@/lib/api/server";

/** The Clubs the caller runs or helps run, by name: every one of them for an Admin. */
export async function managedClubs() {
  const api = await apiWithSession();
  const { data } = await api.GET("/clubs");
  if (!data) {
    throw new Error("GET /clubs failed");
  }
  return data.clubs;
}
