import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AvailabilityForm } from "@/components/availability-form";
import { PageColumn } from "@/components/shell/page-column";
import { ButtonLink } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/states";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { formatDates } from "@/lib/league";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "When you're free" };

/**
 * When the Acting Player is free (#9, #276): their usual week, then each day
 * of a League's current Stage from today, so each of their Games can show the
 * days and times that suit everyone in it. Only theirs: nobody else sees this.
 * A Player not in the League, or a League not started or ended, gets a 404.
 */
export default async function AvailabilityPage({ params, searchParams }: PageProps<"/leagues/[leagueId]/availability">) {
  const [viewer, api, { leagueId }, { saved }] = await Promise.all([getViewer(), apiWithSession(), params, searchParams]);
  const acting = viewer.actingPlayer;
  if (!isId(leagueId) || !acting) {
    notFound();
  }

  const [{ data, response }, week] = await Promise.all([
    api.GET("/leagues/{leagueId}/players/{playerId}/availability", { params: { path: { leagueId, playerId: acting.id } } }),
    api.GET("/players/{playerId}/usual-week", { params: { path: { playerId: acting.id } } }),
  ]);
  if (response.status === 404) {
    notFound();
  }
  if (!data) {
    throw new Error(`GET /leagues/${leagueId}/players/${acting.id}/availability failed with ${response.status}`);
  }
  if (!week.data) {
    throw new Error(`GET /players/${acting.id}/usual-week failed with ${week.response.status}`);
  }

  const { stage } = data;
  return (
    <PageColumn>
      <div className="flex flex-col gap-1">
        <h1 className="text-4xl leading-none font-black break-words">When you&apos;re free</h1>
        <p className="text-fg-muted">
          {acting.name} · Stage {Number(stage.number)}, {formatDates(stage.startDate, stage.endDate)}
        </p>
      </div>
      <p className="text-sm">
        Set your usual week once, then change any day below that&apos;s different. Each of your games shows the days and
        times that suit everyone in it. Only you see this.
      </p>
      {saved === "1" && (
        <p role="status" className="rounded-md border border-success bg-success-muted px-4 py-3 text-sm">
          Saved. Your games show the days and times that suit everyone.
        </p>
      )}
      {saved === "invalid" && (
        <ErrorState
          title="That didn't save"
          description="Give each “From … to …” both times, the second after the first. Nothing was saved."
        />
      )}
      {saved === "refused" && (
        <ErrorState title="That didn't save" description="The Stage changed meanwhile. These are the days it takes now." />
      )}
      <AvailabilityForm
        leagueId={leagueId}
        playerId={acting.id}
        usualWeek={week.data.days}
        // From today: a day gone suits no Game, so it isn't offered (and a save drops it).
        days={data.days.filter((day) => day.date >= data.today)}
      />
      <div>
        <ButtonLink href={`/leagues/${leagueId}`} variant="secondary">
          Back to the ladder
        </ButtonLink>
      </div>
    </PageColumn>
  );
}
