import { joinNotices, leagueWords as words } from "@/words/leagues";
import { navigationWords } from "@/words/navigation";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import { LeagueCard } from "@/components/league-card";
import { LeagueToJoinCard } from "@/components/league-to-join-card";
import { PageTitle } from "@/components/shell/page-title";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { apiWithSession } from "@/lib/api/server";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: navigationWords.leagues };

export default async function LeaguesPage({ searchParams }: PageProps<"/leagues">): Promise<ReactNode> {
  const [viewer, api, query] = await Promise.all([getViewer(), apiWithSession(), searchParams]);
  const { actingPlayer } = viewer;

  if (!actingPlayer) {
    return (
      <>
        <PageTitle>{navigationWords.leagues}</PageTitle>
        <EmptyState title={words.nameFirst} description={words.nameHint} />
      </>
    );
  }

  const { data } = await api.GET("/players/{playerId}/leagues", { params: { path: { playerId: actingPlayer.id } } });
  if (!data) {
    throw new Error(`GET /players/${actingPlayer.id}/leagues failed`);
  }

  const mine = data.leagues.filter((league) => league.joined);
  const joinable = data.leagues.filter((league) => !league.joined);
  const refusal = joinNotices.read(query);
  const inAClub = actingPlayer.clubs.some((club) => club.approved);

  return (
    <>
      <PageTitle>{navigationWords.leagues}</PageTitle>

      {refusal && <ErrorState {...refusal.words} />}

      <section aria-labelledby="mine" className="flex flex-col gap-3 md:grid md:grid-cols-2 md:items-start">
        <h2 id="mine" className="text-base font-semibold md:col-span-2">
          {words.mine(actingPlayer.name)}
        </h2>
        {mine.length === 0 ? (
          <EmptyState title={words.empty} description={words.emptyHint} />
        ) : (
          mine.map((league) => <LeagueCard key={league.id} league={league} playerId={actingPlayer.id} />)
        )}
      </section>

      <section aria-labelledby="joinable" className="flex flex-col gap-3 md:grid md:grid-cols-2 md:items-start">
        <h2 id="joinable" className="text-base font-semibold md:col-span-2">
          {words.joinable}
        </h2>
        {joinable.length === 0 ? (
          <EmptyState title={inAClub ? words.nothing : words.clubFirst} description={inAClub ? words.wait : words.clubHint} />
        ) : (
          joinable.map((league) => <LeagueToJoinCard key={league.id} league={league} playerId={actingPlayer.id} />)
        )}
        {viewer.players.length > 1 && <p className="text-sm text-fg-muted">{words.switchPlayer(actingPlayer.name)}</p>}
      </section>
    </>
  );
}
