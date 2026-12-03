import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SocialSettingsCard } from "@/components/social-settings-card";
import { SocialWeeks } from "@/components/social-weeks";
import { ButtonLink } from "@/components/ui/button";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { WEEKS_A_PAGE, describeWhen, weeksOffset, weeksPager } from "@/lib/social";

export const metadata: Metadata = { title: "Social" };

/**
 * One Social as its members see it (#15): how it runs and who it's for, and its weeks to come and past, a page at a
 * time, each opening the week's page with its list. The past weeks' draws and scores come with #16. Anyone who sees
 * the Social sees this; whoever runs it also has the way to its managers' page.
 */
export default async function MemberSocialPage({ params, searchParams }: PageProps<"/socials/[socialId]">) {
  const [api, { socialId }, query] = await Promise.all([apiWithSession(), params, searchParams]);
  if (!isId(socialId)) {
    notFound();
  }

  const { data: social, response } = await api.GET("/socials/{socialId}", { params: { path: { socialId } } });
  if (response.status === 404 || response.status === 403) {
    notFound();
  }
  if (!social) {
    throw new Error(`GET /socials/${socialId} failed with ${response.status}`);
  }

  const offsets = { upcoming: weeksOffset(query.upcoming), past: weeksOffset(query.past) };
  const weeks = (past: boolean, offset: number) =>
    api.GET("/socials/{socialId}/sessions", { params: { path: { socialId }, query: { past, offset, limit: WEEKS_A_PAGE } } });
  const [{ data: toCome }, { data: played }] = await Promise.all([weeks(false, offsets.upcoming), weeks(true, offsets.past)]);
  if (!toCome || !played) {
    throw new Error(`GET /socials/${socialId}/sessions failed`);
  }

  const basePath = `/socials/${socialId}`;
  const ended = social.endedAt !== null;

  return (
    <>
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-4xl leading-none font-black break-words">{social.name}</h1>
        <p className="text-fg-muted">
          {social.clubName} · {describeWhen(social.weekday, social.startTime, social.endTime)}
        </p>
      </div>

      {/* From md, the cards sit two by two (#225). */}
      <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:items-start">
        <SocialSettingsCard social={social} forMembers />
        {!ended && (
          <SocialWeeks
            basePath={basePath}
            title="Weeks to come"
            weeks={toCome.sessions}
            total={Number(toCome.page.total)}
            offset={offsets.upcoming}
            empty="None: the social has no weeks left."
            {...weeksPager(basePath, offsets, "upcoming", Number(toCome.page.total))}
          />
        )}
        <SocialWeeks
          basePath={basePath}
          title="Past weeks"
          weeks={played.sessions}
          total={Number(played.page.total)}
          offset={offsets.past}
          empty="None yet: its first week is still to come."
          {...weeksPager(basePath, offsets, "past", Number(played.page.total))}
        />
      </div>

      {social.canManage && (
        <ButtonLink href={`/manage/socials/${socialId}`} variant="secondary" className="md:self-start">
          Run it on Manage
        </ButtonLink>
      )}
      <ButtonLink href="/socials" variant="ghost" className="md:self-start">
        Back to Socials
      </ButtonLink>
    </>
  );
}
