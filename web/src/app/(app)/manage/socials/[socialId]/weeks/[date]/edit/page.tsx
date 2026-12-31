import { socialRunningWords as words } from "@/words/social-running";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { formatDayWithYear } from "@/lib/dates";
import { PageColumn } from "@/components/shell/page-column";
import { SocialForm } from "@/components/social-form";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { describeCourts, describeFormat, describeSingles, isWeekDate } from "@/lib/social";
import { hhmm } from "@/lib/times";
import { getViewer } from "@/lib/viewer";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";

export const metadata: Metadata = { title: words.editPage };

export default async function EditSocialWeekPage({
  params,
}: PageProps<"/manage/socials/[socialId]/weeks/[date]/edit">): Promise<ReactNode> {
  const [viewer, api, { socialId, date }] = await Promise.all([getViewer(), apiWithSession(), params]);
  if (!viewer.manages || !isId(socialId) || !isWeekDate(date)) {
    notFound();
  }

  const [{ data: week, response }, { data: social }] = await Promise.all([
    api.GET("/socials/{socialId}/sessions/{date}", { params: { path: { socialId, date } } }),
    api.GET("/socials/{socialId}", { params: { path: { socialId } } }),
  ]);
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
      <BackLink href={`/manage/socials/${socialId}/weeks/${week.date}`}>{words.backToWeek}</BackLink>
      <div className="flex flex-col gap-1">
        <PageTitle>{words.editTitle(formatDayWithYear(week.date))}</PageTitle>
        <p className="text-fg-muted">{week.socialName}</p>
      </div>
      <p className="text-sm break-words">
        <span className="font-semibold">{words.usual}</span> {hhmm(social.startTime)}–{hhmm(social.endTime)},{" "}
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
    </PageColumn>
  );
}
