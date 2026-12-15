import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LeagueRows } from "@/components/club-leagues";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { apiWithSession } from "@/lib/api/server";
import { clubHref } from "@/lib/club";
import { isId } from "@/lib/ids";
import { managedClubs } from "@/lib/managed-clubs";
import { getViewer } from "@/lib/viewer";
import { PageTitle } from "@/components/shell/page-title";

export const metadata: Metadata = { title: "Ended leagues" };

/**
 * A Club's Leagues that have ended, linked from its page: all of them for its managers, and their own for a League
 * manager, as the API gives them.
 */
export default async function EndedLeaguesPage({ params }: PageProps<"/manage/clubs/[clubId]/ended-leagues">) {
  const [api, { clubId }] = await Promise.all([apiWithSession(), params]);
  // Only an id goes into an API path (lib/ids.ts): checked before the read starts, since nothing else has matched it yet.
  if (!isId(clubId)) {
    notFound();
  }
  // Read before the viewer and their Clubs say whether to show it: the API refuses it to anyone it isn't for.
  const [viewer, clubs, { data: leagueList }] = await Promise.all([
    getViewer(),
    managedClubs(),
    api.GET("/clubs/{clubId}/leagues", { params: { path: { clubId }, query: { ended: true } } }),
  ]);
  if (!viewer.manages) {
    notFound();
  }
  const club = clubs.find(({ id }) => id === clubId);
  if (!club) {
    notFound();
  }
  if (!leagueList) {
    throw new Error(`GET /clubs/${clubId}/leagues?ended=true failed`);
  }

  return (
    <>
      <div>
        <PageTitle>Ended leagues</PageTitle>
        <p className="text-fg-muted">{club.name}</p>
      </div>

      <Card title={`Ended (${leagueList.leagues.length})`}>
        {leagueList.leagues.length === 0 ? (
          <p className="text-sm text-fg-muted">None has ended yet.</p>
        ) : (
          <LeagueRows leagues={leagueList.leagues} />
        )}
      </Card>

      <ButtonLink href={clubHref(club.id)} variant="ghost" className="md:self-start">
        Back to Manage
      </ButtonLink>
    </>
  );
}
