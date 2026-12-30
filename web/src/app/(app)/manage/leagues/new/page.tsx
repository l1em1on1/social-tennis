import { clubEventWords } from "@/words/club-events";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LeagueSetupForm } from "@/components/league-setup-form";
import { PageColumn } from "@/components/shell/page-column";
import { BackLink } from "@/components/ui/back-link";
import { clubHref } from "@/lib/club";
import { managedClubs } from "@/lib/managed-clubs";
import { getViewer } from "@/lib/viewer";
import { PageTitle } from "@/components/shell/page-title";

export const metadata: Metadata = { title: clubEventWords.newLeague };

export default async function NewLeaguePage({ searchParams }: PageProps<"/manage/leagues/new">): Promise<ReactNode> {
  const [viewer, clubs, { club: clubId }] = await Promise.all([getViewer(), managedClubs(), searchParams]);
  if (!viewer.manages) {
    notFound();
  }

  // Someone who only runs a League there can't create another: the API would refuse the form.
  const club = clubs.find(({ id }) => id === clubId);
  if (!club?.canCreateLeagues) {
    notFound();
  }

  return (
    <PageColumn>
      <BackLink href={clubHref(club.id)}>{clubEventWords.back}</BackLink>
      <div>
        <PageTitle>{clubEventWords.newLeague}</PageTitle>
        <p className="text-fg-muted">{club.name}</p>
      </div>
      {/* Today where the Club is, as the API says (ADR-0016): its zone and clock, not this server's. */}
      <LeagueSetupForm clubId={club.id} today={club.today} />
    </PageColumn>
  );
}
