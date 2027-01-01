import { listPlannerWords } from "@/words/social-list-planner";
import { socialManagementWords } from "@/words/social-management";
import { socialWeekWords } from "@/words/social-week";
import { publicUrl } from "@/lib/session";
import { SocialWeekShare } from "@/components/social-week-share";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { formatDayWithYear } from "@/lib/dates";
import { OtherReplies } from "@/components/other-replies";
import { SocialDrawCard } from "@/components/social-draw-card";
import { SocialListAdd } from "@/components/social-list-add";
import { SocialListPlanner } from "@/components/social-list-planner";
import { SocialScoreNotice } from "@/components/social-score-notices";
import { SocialWeekSummary } from "@/components/social-week-summary";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icons";
import { apiWithSession } from "@/lib/api/server";
import { pictureOf } from "@/lib/draw-picture";
import { isId } from "@/lib/ids";
import { drawPlaces, isOver, isWeekDate } from "@/lib/social";
import { hhmm } from "@/lib/times";
import { getViewer } from "@/lib/viewer";
import { WeekNotice } from "./notices";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";

export const metadata: Metadata = { title: socialWeekWords.page };

/**
 * A member who can see the Social but doesn't run it is answered as for a page
 * that isn't there.
 */
export default async function SocialWeekPage({
  params,
  searchParams,
}: PageProps<"/manage/socials/[socialId]/weeks/[date]">): Promise<ReactNode> {
  const [viewer, api, { socialId, date }, query] = await Promise.all([getViewer(), apiWithSession(), params, searchParams]);
  if (!viewer.manages || !isId(socialId) || !isWeekDate(date)) {
    notFound();
  }

  const path = { params: { path: { socialId, date } } };
  const [{ data: week, response }, { data: social }, { data: others }] = await Promise.all([
    api.GET("/socials/{socialId}/sessions/{date}", path),
    api.GET("/socials/{socialId}", { params: { path: { socialId } } }),
    api.GET("/socials/{socialId}/sessions/{date}/other-replies", path),
  ]);
  // A week of a Social they can see, but don't run, is a member's; and a date that isn't one of its weeks, none at all.
  if (response.status === 404 || response.status === 403 || (week && !week.canManage)) {
    notFound();
  }
  if (!week || !social || !others) {
    throw new Error(`GET /socials/${socialId}/sessions/${date} failed with ${response.status}`);
  }
  // Its managers change the list while the week is open, and on the night too, until it ends.
  const listOpen = (week.status === "Open" || week.status === "Started") && social.endedAt === null;
  const { data: addableList } = listOpen ? await api.GET("/socials/{socialId}/sessions/{date}/addable-players", path) : { data: undefined };
  if (listOpen && !addableList) {
    throw new Error(`GET /socials/${socialId}/sessions/${date}/addable-players failed`);
  }

  const { list, draw } = week;
  const times = `${hhmm(week.startTime)}–${hhmm(week.endTime)}`;
  const ins = [...list.playing, ...list.waiting];

  return (
    <>
      <div className="-my-2 flex items-center justify-between gap-2">
        <div className="flex min-w-0 py-2">
          <BackLink href={`/manage/socials/${socialId}`}>{socialManagementWords.backTo(week.socialName)}</BackLink>
        </div>
        <SocialWeekShare
          key={week.date}
          url={publicUrl(`/socials/${socialId}/weeks/${week.date}`)}
          date={week.date}
          draw={week.status === "Cancelled" ? null : pictureOf(week.socialName, `${formatDayWithYear(week.date)} · ${times}`, draw)}
        />
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <PageTitle>{formatDayWithYear(week.date)}</PageTitle>
        <p className="wrap-anywhere text-fg-muted">
          {week.socialName} · {times}
        </p>
      </div>

      <WeekNotice query={query} ins={ins} />
      <SocialScoreNotice query={query} draw={draw} />

      {/* Keyed by its status, so "Change ⋯" closes once an action under it has changed the week. */}
      <SocialWeekSummary key={week.status} socialId={socialId} week={week} ended={social.endedAt !== null} />

      <div className="flex flex-col gap-4 md:grid md:grid-cols-[3fr_2fr] md:items-start">
        <SocialDrawCard socialId={socialId} week={week} manage ended={social.endedAt !== null} />

        <Card
          title={socialWeekWords.list(ins.length)}
          aside={
            listOpen && ins.length > 1 ? (
              // Heard too: tapping a name, then where it goes, is a screen reader's way as well as a thumb's.
              <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-court-muted">
                <Icon name="grip" className="size-4" /> {listPlannerWords.sort}
              </span>
            ) : undefined
          }
        >
          <div className="flex flex-col gap-4">
            {/* Keyed by who's on it, so names added or taken off elsewhere start it again from the list as saved. */}
            <SocialListPlanner
              key={ins
                .map((entry) => entry.id)
                .sort()
                .join()}
              socialId={socialId}
              date={week.date}
              courts={week.courts.length}
              singles={week.singles}
              ins={ins}
              maybes={list.maybes}
              cut={{
                playing: list.playing.length,
                doublesCourts: list.doublesCourts,
                singlesCourts: list.singlesCourts,
              }}
              drawn={
                draw && {
                  ...drawPlaces(draw),
                  doublesCourts: draw.doublesCourts,
                  singlesCourts: draw.singlesCourts,
                }
              }
              editable={listOpen}
              over={isOver(week.status)}
              off={week.status === "Cancelled"}
            />
            <OtherReplies outs={others.outs} noReply={others.noReply} />
            {listOpen && addableList && (
              <SocialListAdd
                socialId={socialId}
                date={week.date}
                clubName={social.clubName}
                invitationOnly={social.invitationOnly}
                addable={addableList.players}
              />
            )}
          </div>
        </Card>
      </div>
    </>
  );
}
