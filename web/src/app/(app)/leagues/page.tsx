import type { ReactNode } from "react";
import type { Metadata } from "next";
import { LeagueCard } from "@/components/league-card";
import { LeagueToJoinCard } from "@/components/league-to-join-card";
import { PageTitle } from "@/components/shell/page-title";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { apiWithSession } from "@/lib/api/server";
import { getViewer } from "@/lib/viewer";
import { joinNotices } from "./notices";

export const metadata: Metadata = { title: "Leagues" };

/**
 * Leagues, for the Acting Player: the ones they're in, then the
 * ones at their Clubs they could join, with the state of any request.
 */
export default async function LeaguesPage({ searchParams }: PageProps<"/leagues">): Promise<ReactNode> {
  const [viewer, api, query] = await Promise.all([getViewer(), apiWithSession(), searchParams]);
  const { actingPlayer } = viewer;

  if (!actingPlayer) {
    return (
      <>
        <PageTitle>Leagues</PageTitle>
        <EmptyState title="Tell us your name first" description="Save it on Home, then join a club and its leagues." />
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
      <PageTitle>Leagues</PageTitle>

      {refusal && <ErrorState {...refusal.words} />}

      <section aria-labelledby="mine" className="flex flex-col gap-3 md:grid md:grid-cols-2 md:items-start">
        <h2 id="mine" className="text-base font-semibold md:col-span-2">
          {actingPlayer.name}&apos;s leagues
        </h2>
        {mine.length === 0 ? (
          <EmptyState title="Not in a league yet" description="Ask to join one below, or a manager can add you." />
        ) : (
          mine.map((league) => <LeagueCard key={league.id} league={league} playerId={actingPlayer.id} />)
        )}
      </section>

      <section aria-labelledby="joinable" className="flex flex-col gap-3 md:grid md:grid-cols-2 md:items-start">
        <h2 id="joinable" className="text-base font-semibold md:col-span-2">
          You can join
        </h2>
        {joinable.length === 0 ? (
          <EmptyState
            title={inAClub ? "Nothing else to join" : "Join a club first"}
            description={
              inAClub
                ? "When a manager sets up a new league at your club, it shows up here."
                : "Leagues belong to a club. Ask your club's manager for its join link, or to add you."
            }
          />
        ) : (
          joinable.map((league) => <LeagueToJoinCard key={league.id} league={league} playerId={actingPlayer.id} />)
        )}
        {viewer.players.length > 1 && (
          <p className="text-sm text-fg-muted">
            You&apos;re looking as {actingPlayer.name}. To see someone else&apos;s leagues, switch player at the top.
          </p>
        )}
      </section>
    </>
  );
}
