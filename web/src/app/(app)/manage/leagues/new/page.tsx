import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LeagueSetupForm } from "@/components/league-setup-form";
import { PageColumn } from "@/components/shell/page-column";
import { managedClubs } from "@/lib/managed-clubs";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "New league" };

/** League setup (wireframe M2), for the Club named in `?club=`. */
export default async function NewLeaguePage({ searchParams }: PageProps<"/manage/leagues/new">) {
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
      <div>
        <h1 className="text-4xl leading-none font-black">New league</h1>
        <p className="text-fg-muted">{club.name}</p>
      </div>
      {/* Today where the Club is, as the API says (ADR-0016): its zone and clock, not this server's. */}
      <LeagueSetupForm clubId={club.id} today={club.today} />
    </PageColumn>
  );
}
