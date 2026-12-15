import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { EmptyState } from "@/components/ui/states";
import { clubHref } from "@/lib/club";
import { managedClubs } from "@/lib/managed-clubs";
import { LAST_CLUB_COOKIE } from "@/lib/session";
import { getViewer } from "@/lib/viewer";
import { PageTitle } from "@/components/shell/page-title";

export const metadata: Metadata = { title: "Manage" };

/** Opens at a Club: the one opened last, or else the first. */
export default async function ManagePage() {
  const [viewer, jar] = await Promise.all([getViewer(), cookies()]);
  if (!viewer.manages) {
    notFound();
  }
  // After the check, not beside it: started together, a member who manages nothing sometimes got the not-found page
  // with its streamed content still hidden (screens.spec.ts, "Manage, which a Player can't open": 3 runs in 8, #550).
  const clubs = await managedClubs();
  const last = jar.get(LAST_CLUB_COOKIE.name)?.value;
  const club = clubs.find(({ id }) => id === last) ?? clubs[0];
  if (club) {
    redirect(clubHref(club.id));
  }

  return (
    <>
      <PageTitle>Manage</PageTitle>
      <EmptyState title="No clubs yet" description="An Admin sets up the club." />
    </>
  );
}
