import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SocialManagers } from "@/components/social-managers";
import { SocialSettingsCard } from "@/components/social-settings-card";
import { SocialWeeks } from "@/components/social-weeks";
import { ButtonLink } from "@/components/ui/button";
import { apiWithSession } from "@/lib/api/server";
import { clubHref } from "@/lib/club";
import { isId } from "@/lib/ids";
import { WEEKS_A_PAGE, WEEKS_TO_COME, describeWhen, pastWeeksPager, weeksOffset } from "@/lib/social";
import { getViewer } from "@/lib/viewer";
import { SocialNotice } from "./notices";

export const metadata: Metadata = { title: "Social" };

/**
 * One Social as its managers run it (#15): its settings, which they change or end it from; its weeks to come, four
 * weeks ahead on one page (#342), and its past weeks, a page at a time, each opening the week's own page; and who runs
 * it, which a manager of its Club and its own managers decide (#341). A member who can see the Social but doesn't run
 * it is answered as for a page that isn't there.
 */
export default async function SocialPage({ params, searchParams }: PageProps<"/manage/socials/[socialId]">) {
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
  const weeks = (pastWeeks: boolean, offset: number, limit: number) =>
    api.GET("/socials/{socialId}/sessions", { params: { path: { socialId }, query: { past: pastWeeks, offset, limit } } });
  const [{ data: toCome }, { data: played }, { data: addable }] = await Promise.all([
    weeks(false, 0, WEEKS_TO_COME),
    weeks(true, past, WEEKS_A_PAGE),
    // Who could be given it (#341): the Club's Social managers who don't run it yet, as the API says, emails for its managers.
    api.GET("/socials/{socialId}/addable-managers", { params: { path: { socialId } } }),
  ]);
  if (!toCome || !played || !addable) {
    throw new Error(`GET /socials/${socialId}/sessions or /addable-managers failed`);
  }

  const ended = social.endedAt !== null;

  return (
    <>
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-4xl leading-none font-black break-words">{social.name}</h1>
        <p className="text-fg-muted">
          {social.clubName} · {describeWhen(social.weekday, social.startTime, social.endTime)}
        </p>
      </div>

      <SocialNotice query={query} social={social} />

      {/* From md, the cards sit two by two (#225). */}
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

        {!ended && (
          <SocialWeeks
            basePath={`/manage/socials/${social.id}`}
            title="Weeks to come"
            weeks={toCome.sessions}
            total={Number(toCome.page.total)}
            empty="None: the social has no weeks left."
          />
        )}
        <SocialWeeks
          basePath={`/manage/socials/${social.id}`}
          title="Past weeks"
          weeks={played.sessions}
          total={Number(played.page.total)}
          offset={past}
          empty="None yet: its first week is still to come."
          {...pastWeeksPager(`/manage/socials/${social.id}`, past, Number(played.page.total))}
        />
      </div>

      <ButtonLink href={clubHref(social.clubId)} variant="ghost" className="md:self-start">
        Back to Manage
      </ButtonLink>
    </>
  );
}
