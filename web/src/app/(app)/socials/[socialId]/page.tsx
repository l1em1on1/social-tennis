import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SocialNotificationSwitch } from "@/components/notification-switch";
import { SocialRatingCard } from "@/components/social-rating-card";
import { SocialSettingsCard } from "@/components/social-settings-card";
import { SocialWeeks } from "@/components/social-weeks";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { components } from "@/lib/api/schema";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { WEEKS_TO_COME, comingUp, describeWhen } from "@/lib/social";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";

export const metadata: Metadata = { title: "Social" };

/**
 * One Social as its members see it: how it runs and who it's for, and the weeks coming up: the next one played (the
 * open one, or tonight's on the night) and the one played after it, with the weeks off before and between them and any
 * opened early after (`comingUp`), each opening the week's page with its list, and their own ratings in it, once they
 * have a game there with a score, and their switch for its notifications. Its past weeks are a tap away, on a page
 * of their own. Anyone who sees the Social sees this; whoever runs it also has the way to its managers' page.
 */
export default async function MemberSocialPage({ params }: PageProps<"/socials/[socialId]">): Promise<ReactNode> {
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

  /** The Social's weeks: every one to come, to pick those coming up from; and one past, to say whether there are any. */
  const weeks = (past: boolean, limit: number): Promise<{ data?: components["schemas"]["GetSocialSessionsResponse"] }> =>
    api.GET("/socials/{socialId}/sessions", { params: { path: { socialId }, query: { past, limit } } });
  const [{ data: toCome }, { data: played }] = await Promise.all([weeks(false, WEEKS_TO_COME), weeks(true, 1)]);
  if (!toCome || !played) {
    throw new Error(`GET /socials/${socialId}/sessions failed`);
  }

  const basePath = `/socials/${socialId}`;
  const ended = social.endedAt !== null;

  return (
    <>
      <BackLink href="/socials">Back to Socials</BackLink>
      <div className="flex min-w-0 flex-col gap-1">
        <PageTitle>{social.name}</PageTitle>
        <p className="text-fg-muted">
          {social.clubName} · {describeWhen(social.weekday, social.startTime, social.endTime)}
        </p>
      </div>

      <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:items-start">
        <SocialSettingsCard social={social} forMembers />
        <div className="flex flex-col gap-4">
          {!ended && (
            <SocialWeeks
              basePath={basePath}
              title="Coming up"
              weeks={comingUp(toCome.sessions)}
              empty="None: the social has no weeks left."
            />
          )}
          <SocialRatingCard ratings={social.yourRatings} />
          {!ended && social.notificationsOn !== null && (
            <Card title="Notifications">
              <SocialNotificationSwitch socialId={socialId} on={social.notificationsOn} />
            </Card>
          )}
        </div>
      </div>

      {played.page.total > 0 && (
        <ButtonLink href={`${basePath}/past-weeks`} variant="secondary" className="md:self-start">
          Past weeks
        </ButtonLink>
      )}
      {social.canManage && (
        <ButtonLink href={`/manage/socials/${socialId}`} variant="secondary" className="md:self-start">
          Run it on Manage
        </ButtonLink>
      )}
    </>
  );
}
