import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { formatDayWithYear } from "@/lib/dates";
import { PageColumn } from "@/components/shell/page-column";
import { SocialForm } from "@/components/social-form";
import { ButtonLink } from "@/components/ui/button";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { describeCourts, describeFormat, describeSingles, isWeekDate } from "@/lib/social";
import { hhmm } from "@/lib/times";
import { getViewer } from "@/lib/viewer";
import { PageTitle } from "@/components/shell/page-title";

export const metadata: Metadata = { title: "Change a week" };

/**
 * Its manager changes one week of a Social, for that week alone: its times, courts, format, singles and a note, until
 * it starts. The Social's own settings are beside it, to set anything back to.
 */
export default async function EditSocialWeekPage({ params }: PageProps<"/manage/socials/[socialId]/weeks/[date]/edit">) {
  const [viewer, api, { socialId, date }] = await Promise.all([getViewer(), apiWithSession(), params]);
  if (!viewer.manages || !isId(socialId) || !isWeekDate(date)) {
    notFound();
  }

  const [{ data: week, response }, { data: social }] = await Promise.all([
    api.GET("/socials/{socialId}/sessions/{date}", { params: { path: { socialId, date } } }),
    api.GET("/socials/{socialId}", { params: { path: { socialId } } }),
  ]);
  // Only a week still to start, of a Social still running, changes: the week's page offers no way here otherwise.
  const changeable = week && ["Upcoming", "Open", "Cancelled"].includes(week.status) && social?.endedAt === null;
  if (response.status === 404 || response.status === 403 || (week && (!week.canManage || !changeable))) {
    notFound();
  }
  if (!week || !social) {
    throw new Error(`GET /socials/${socialId}/sessions/${date} failed with ${response.status}`);
  }
  const { data: courtList } = await api.GET("/clubs/{clubId}/courts", { params: { path: { clubId: social.clubId } } });
  if (!courtList) {
    throw new Error(`GET /clubs/${social.clubId}/courts failed`);
  }

  return (
    <PageColumn>
      <div className="flex flex-col gap-1">
        <PageTitle>Change {formatDayWithYear(week.date)}</PageTitle>
        <p className="text-fg-muted">{week.socialName}</p>
      </div>
      <p className="text-sm break-words">
        <span className="font-semibold">The social&apos;s usual:</span> {hhmm(social.startTime)}–{hhmm(social.endTime)},{" "}
        {describeCourts(social.courts).toLowerCase()}, {describeFormat(social.format, social.riverStart).toLowerCase()},{" "}
        {describeSingles(social.singles).toLowerCase()}.
      </p>
      <SocialForm
        mode="week"
        clubCourts={courtList.courts}
        courtClashes={week.courtClashes}
        socialId={socialId}
        date={week.date}
        week={{
          startTime: week.startTime,
          endTime: week.endTime,
          courts: week.courts,
          format: week.format,
          riverStart: week.riverStart,
          singles: week.singles,
          note: week.note,
        }}
        roundMinutes={week.roundMinutes}
      />
      <div>
        <ButtonLink href={`/manage/socials/${socialId}/weeks/${week.date}`} variant="secondary">
          Back to the week
        </ButtonLink>
      </div>
    </PageColumn>
  );
}
