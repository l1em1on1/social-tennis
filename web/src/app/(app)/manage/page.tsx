import { manageWords } from "@/words/manage";
import { navigationWords } from "@/words/navigation";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { EmptyState } from "@/components/ui/states";
import { clubHref } from "@/lib/club";
import { managedClubs } from "@/lib/managed-clubs";
import { LAST_CLUB_COOKIE } from "@/lib/session";
import { getViewer } from "@/lib/viewer";
import { PageTitle } from "@/components/shell/page-title";

export const metadata: Metadata = { title: navigationWords.manage };

export default async function ManagePage(): Promise<ReactNode> {
  const [viewer, jar] = await Promise.all([getViewer(), cookies()]);
  if (!viewer.manages) {
    notFound();
  }
  // After the check, not beside it: a member who manages nothing gets the not-found page without this read being made
  // (screens.spec.ts, "Manage, which a Player can't open").
  const clubs = await managedClubs();
  const last = jar.get(LAST_CLUB_COOKIE.name)?.value;
  const club = clubs.find(({ id }) => id === last) ?? clubs[0];
  if (club) {
    redirect(clubHref(club.id));
  }

  return (
    <>
      <PageTitle>{navigationWords.manage}</PageTitle>
      <EmptyState title={manageWords.empty} description={manageWords.emptyHint} />
    </>
  );
}
