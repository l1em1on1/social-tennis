import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SocialInvitations } from "@/components/social-invitations";
import { SocialManagers } from "@/components/social-managers";
import { SocialSettingsCard } from "@/components/social-settings-card";
import { SocialWeeks } from "@/components/social-weeks";
import type { components } from "@/lib/api/schema";
import { apiWithSession } from "@/lib/api/server";
import { clubHref } from "@/lib/club";
import { isId } from "@/lib/ids";
import { WEEKS_A_PAGE, WEEKS_TO_COME, describeWhen, pastWeeksPager, weeksOffset } from "@/lib/social";
import { getViewer } from "@/lib/viewer";
import { SocialNotice } from "./notices";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";

export const metadata: Metadata = { title: "Social" };

/**
 * One Social as its managers run it: its settings, which they change or end it from; its weeks to come, four weeks
 * ahead on one page, and its past weeks, a page at a time, each opening the week's own page; who runs it, which a
 * manager of its Club and its own managers decide; and who's invited, which they decide too. A member who can see the
 * Social but doesn't run it is answered as for a page that isn't there.
 */
export default async function SocialPage({ params, searchParams }: PageProps<"/manage/socials/[socialId]">): Promise<ReactNode> {
  const [viewer, api, { socialId }, query] = await Promise.all([getViewer(), apiWithSession(), params, searchParams]);
  if (!viewer.manages || !isId(socialId)) {
    notFound();
  }

  const { data: social, response } = await api.GET("/socials/{socialId}", { params: { path: { socialId } } });
  // GET /socials/{id} is for every member: this page is for those who run it.
  if (response.status === 404 || response.status === 403 || (social && !social.canManage)) {
    notFound();
  }
  if (!social) {
    throw new Error(`GET /socials/${socialId} failed with ${response.status}`);
  }

  const past = weeksOffset(query.past);
  /** A page of the Social's weeks: those gone, or those to come. */
  const weeks = (
    pastWeeks: boolean,
    offset: number,
    limit: number,
  ): Promise<{ data?: components["schemas"]["GetSocialSessionsResponse"] }> =>
    api.GET("/socials/{socialId}/sessions", { params: { path: { socialId }, query: { past: pastWeeks, offset, limit } } });
  const [{ data: toCome }, { data: played }, { data: addable }, { data: invitations }] = await Promise.all([
    weeks(false, 0, WEEKS_TO_COME),
    weeks(true, past, WEEKS_A_PAGE),
    // Who could be given it: the Club's Social managers who don't run it yet, as the API says, emails for its managers.
    api.GET("/socials/{socialId}/addable-managers", { params: { path: { socialId } } }),
    // Its invitations: the Club's members by name, each saying whether they're invited, emails for its managers.
    api.GET("/socials/{socialId}/invitations", { params: { path: { socialId } } }),
  ]);
  if (!toCome || !played || !addable || !invitations) {
    throw new Error(`GET /socials/${socialId}/sessions, /addable-managers or /invitations failed`);
  }

  const ended = social.endedAt !== null;

  return (
    <>
      <BackLink href={clubHref(social.clubId)}>Back to Manage</BackLink>
      <div className="flex min-w-0 flex-col gap-1">
        <PageTitle>{social.name}</PageTitle>
        <p className="text-fg-muted">
          {social.clubName} · {describeWhen(social.weekday, social.startTime, social.endTime)}
        </p>
      </div>

      <SocialNotice query={query} social={social} invitees={invitations.players} />

      <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:items-start">
        <SocialSettingsCard social={social} />

        <SocialManagers
          social={{
            id: social.id,
            name: social.name,
            clubName: social.clubName,
            ended,
            managers: social.managers,
            runsClub: social.runsClub,
          }}
          couldRun={addable.managers}
          viewerId={viewer.userId}
        />

        <SocialInvitations
          social={{ id: social.id, name: social.name, clubName: social.clubName, ended, invitationOnly: social.invitationOnly }}
          players={invitations.players}
        />

        {!ended && (
          <SocialWeeks
            basePath={`/manage/socials/${social.id}`}
            title="Weeks to come"
            weeks={toCome.sessions}
            total={toCome.page.total}
            empty="None: the social has no weeks left."
          />
        )}
        <SocialWeeks
          basePath={`/manage/socials/${social.id}`}
          title="Past weeks"
          weeks={played.sessions}
          total={played.page.total}
          offset={past}
          empty="None yet: its first week is still to come."
          {...pastWeeksPager(`/manage/socials/${social.id}`, past, played.page.total)}
        />
      </div>
    </>
  );
}
