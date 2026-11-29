import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DefaultTimesForm } from "@/components/default-times-form";
import { PageColumn } from "@/components/shell/page-column";
import { ButtonLink } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/states";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Default times" };

/**
 * A Player's default times (#276; owner, 2026-11-29), on their profile: the
 * time a day they pick takes in every League, unless they give it its own.
 * Only for a Player this login holds; a parent sets each child's. `league`,
 * a League id, is where "Back" goes when the Player came from its days.
 */
export default async function DefaultTimesPage({ params, searchParams }: PageProps<"/profiles/[playerId]/default-times">) {
  const [viewer, api, { playerId }, { saved, league }] = await Promise.all([getViewer(), apiWithSession(), params, searchParams]);
  const player = viewer.players.find((p) => p.id === playerId);
  if (!isId(playerId) || !player) {
    notFound();
  }
  const leagueId = typeof league === "string" && isId(league) ? league : undefined;

  const { data, response } = await api.GET("/players/{playerId}/default-times", { params: { path: { playerId } } });
  if (response.status === 404) {
    notFound();
  }
  if (!data) {
    throw new Error(`GET /players/${playerId}/default-times failed with ${response.status}`);
  }

  return (
    <PageColumn>
      <div className="flex flex-col gap-1">
        <h1 className="text-4xl leading-none font-black break-words">Default times</h1>
        <p className="text-fg-muted break-words">{player.name} · for all your leagues</p>
      </div>
      <p className="text-sm">
        Your usual hours for each weekday. Days you pick in a league start with these, and you can change any of them
        there. You still pick the days in each league.
      </p>
      {saved === "1" && (
        <p role="status" className="rounded-md border border-success bg-success-muted px-4 py-3 text-sm">
          Saved. Days you&apos;ve picked now use these, apart from any you&apos;ve changed.
        </p>
      )}
      {saved === "invalid" && (
        <ErrorState
          title="That didn't save"
          description="Each “From – to” needs a start and a later end. Nothing was saved."
        />
      )}
      <DefaultTimesForm
        key={data.days.map((day) => `${day.weekday}|${day.from}|${day.to}`).join(",")}
        playerId={playerId}
        leagueId={leagueId}
        defaults={data.days}
      />
      <div>
        <ButtonLink href={leagueId ? `/leagues/${leagueId}/availability` : "/profiles"} variant="secondary">
          {leagueId ? "Back to your availability" : "Back to Profiles"}
        </ButtonLink>
      </div>
    </PageColumn>
  );
}
