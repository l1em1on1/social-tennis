import { clubEventWords } from "@/words/club-events";
import { leagueWords } from "@/words/leagues";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LeagueRows } from "@/components/club-leagues";
import { Card } from "@/components/ui/card";
import { apiWithSession } from "@/lib/api/server";
import { clubHref } from "@/lib/club";
import { isId } from "@/lib/ids";
import { managedClubs } from "@/lib/managed-clubs";
import { getViewer } from "@/lib/viewer";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";

export const metadata: Metadata = { title: clubEventWords.endedLeagues };

/**
 * All of them for its managers, and their own for a League manager, as the API
 * gives them.
 */
export default async function EndedLeaguesPage({ params }: PageProps<"/manage/clubs/[clubId]/ended-leagues">): Promise<ReactNode> {
  const [api, { clubId }] = await Promise.all([apiWithSession(), params]);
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
      <BackLink href={clubHref(club.id)}>{clubEventWords.back}</BackLink>
      <div>
        <PageTitle>{clubEventWords.endedLeagues}</PageTitle>
        <p className="text-fg-muted">{club.name}</p>
      </div>

      <Card title={`${leagueWords.ended} (${leagueList.leagues.length})`}>
        {leagueList.leagues.length === 0 ? (
          <p className="text-sm text-fg-muted">{clubEventWords.noEndedLeagues}</p>
        ) : (
          <LeagueRows leagues={leagueList.leagues} />
        )}
      </Card>
    </>
  );
}
