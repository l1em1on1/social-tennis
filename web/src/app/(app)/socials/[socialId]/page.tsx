import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SocialSettingsCard } from "@/components/social-settings-card";
import { SocialWeeks } from "@/components/social-weeks";
import { ButtonLink } from "@/components/ui/button";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { WEEKS_TO_COME, comingUp, describeWhen } from "@/lib/social";

export const metadata: Metadata = { title: "Social" };

/**
 * One Social as its members see it (#15): how it runs and who it's for, and the weeks coming up (#342): the next one
 * played (the open one, or tonight's on the night) and the one played after it, with the weeks off before and between
 * them and any opened early after (`comingUp`), each opening the week's page with its list. Its past weeks are a tap
 * away, on a page of their own. Anyone who sees the Social sees this; whoever runs it also has the way to its managers'
 * page.
 */
export default async function MemberSocialPage({ params }: PageProps<"/socials/[socialId]">) {
  const [api, { socialId }] = await Promise.all([apiWithSession(), params]);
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

  // Every week to come, to pick those coming up from; and one past week, to say whether there are any.
  const weeks = (past: boolean, limit: number) =>
    api.GET("/socials/{socialId}/sessions", { params: { path: { socialId }, query: { past, limit } } });
  const [{ data: toCome }, { data: played }] = await Promise.all([weeks(false, WEEKS_TO_COME), weeks(true, 1)]);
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
            title="Coming up"
            weeks={comingUp(toCome.sessions)}
            empty="None: the social has no weeks left."
          />
        )}
      </div>

      {Number(played.page.total) > 0 && (
        <ButtonLink href={`${basePath}/past-weeks`} variant="secondary" className="md:self-start">
          Past weeks
        </ButtonLink>
      )}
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
