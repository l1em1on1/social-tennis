import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AvailabilityForm } from "@/components/availability-form";
import { PageColumn } from "@/components/shell/page-column";
import { ButtonLink } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/states";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { firstPickableDay, formatDates } from "@/lib/league";
import { summariseDefaults } from "@/lib/times";
import { getViewer } from "@/lib/viewer";
import { availabilityNotices } from "./notices";

export const metadata: Metadata = { title: "Your availability" };

/**
 * The Acting Player's availability in a League's current Stage (#9, #276;
 * owner, 2026-11-29): when they're free, the days they tick on a calendar, each at their
 * default time for its weekday or its own, so each of their Games can show
 * the days and times that suit everyone in it. Their default times are on
 * their profile, linked from here. Only theirs: nobody else sees this. A
 * Player not in the League, or a League not started or ended, gets a 404.
 */
export default async function AvailabilityPage({ params, searchParams }: PageProps<"/leagues/[leagueId]/availability">) {
  const [viewer, api, { leagueId }, query] = await Promise.all([getViewer(), apiWithSession(), params, searchParams]);
  const acting = viewer.actingPlayer;
  const notice = availabilityNotices.read(query);
  if (!isId(leagueId) || !acting) {
    notFound();
  }

  const [{ data, response }, week] = await Promise.all([
    api.GET("/leagues/{leagueId}/players/{playerId}/availability", { params: { path: { leagueId, playerId: acting.id } } }),
    api.GET("/players/{playerId}/default-times", { params: { path: { playerId: acting.id } } }),
  ]);
  if (response.status === 404) {
    notFound();
  }
  if (!data) {
    throw new Error(`GET /leagues/${leagueId}/players/${acting.id}/availability failed with ${response.status}`);
  }
  if (!week.data) {
    throw new Error(`GET /players/${acting.id}/default-times failed with ${week.response.status}`);
  }

  const { stage } = data;
  // As the form decides: with no day left to pick, there's nothing to tick, so no line asking for it.
  const daysLeft = firstPickableDay(data.today, stage.startDate) <= data.lastDay;
  return (
    <PageColumn>
      <div className="flex flex-col gap-1">
        <h1 className="text-4xl leading-none font-black break-words">Your availability</h1>
        <p className="text-fg-muted">
          {acting.name} · Stage {Number(stage.number)}, {formatDates(stage.startDate, stage.endDate)}
        </p>
      </div>
      {daysLeft && (
        <p className="text-sm">
          Which days could you play? Tick them and we&apos;ll use your usual times. If a day&apos;s different, just change it. Only you can
          see this.
        </p>
      )}
      <div className="flex flex-col gap-1 rounded-md border border-border bg-surface px-4 py-3 text-sm">
        <div className="flex items-center justify-between gap-3">
          <span className="font-semibold">Your usual week</span>
          <Link
            href={`/profiles/${acting.id}/default-times?league=${leagueId}`}
            className="min-h-11 content-center font-medium text-accent underline"
          >
            Change
          </Link>
        </div>
        <p className="text-fg-muted">{summariseDefaults(week.data.days)}</p>
      </div>
      {notice?.kind === "done" && (
        <p role="status" className="rounded-md border border-success bg-success-muted px-4 py-3 text-sm">
          {notice.words}
        </p>
      )}
      {notice?.kind === "refused" && <ErrorState {...notice.words} />}
      <AvailabilityForm
        // A save starts it afresh, so its list can't outlive what was saved.
        key={data.days.map((day) => `${day.date}|${day.times}|${day.from}|${day.to}`).join(",")}
        leagueId={leagueId}
        playerId={acting.id}
        firstDay={stage.startDate}
        lastDay={data.lastDay}
        // From today: a day gone suits no Game, so it isn't offered (and a save drops it).
        today={data.today}
        days={data.days}
        defaults={week.data.days}
      />
      <div>
        <ButtonLink href={`/leagues/${leagueId}`} variant="secondary">
          Back to the ladder
        </ButtonLink>
      </div>
    </PageColumn>
  );
}
