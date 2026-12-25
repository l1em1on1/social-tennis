import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageColumn } from "@/components/shell/page-column";
import { SocialForm } from "@/components/social-form";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { getViewer } from "@/lib/viewer";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";

export const metadata: Metadata = { title: "Change a social" };

/**
 * Its manager changes a Social's settings: the same form as a new one's, without the day, which stays. An ended
 * Social changes no more, so its page has no way here.
 */
export default async function EditSocialPage({ params }: PageProps<"/manage/socials/[socialId]/edit">): Promise<ReactNode> {
  const [viewer, api, { socialId }] = await Promise.all([getViewer(), apiWithSession(), params]);
  if (!viewer.manages || !isId(socialId)) {
    notFound();
  }

  const { data: social, response } = await api.GET("/socials/{socialId}", { params: { path: { socialId } } });
  if (response.status === 404 || response.status === 403 || (social && (!social.canManage || social.endedAt !== null))) {
    notFound();
  }
  if (!social) {
    throw new Error(`GET /socials/${socialId} failed with ${response.status}`);
  }
  const { data: courtList } = await api.GET("/clubs/{clubId}/courts", { params: { path: { clubId: social.clubId } } });
  if (!courtList) {
    throw new Error(`GET /clubs/${social.clubId}/courts failed`);
  }

  return (
    <PageColumn>
      <BackLink href={`/manage/socials/${social.id}`}>Back to {social.name}</BackLink>
      <div className="flex flex-col gap-1">
        <PageTitle>Change {social.name}</PageTitle>
        <p className="text-fg-muted">
          {social.clubName} · every {social.weekday}, which stays: to move the night, end this social and create another.
        </p>
      </div>
      {/* Its settings only: the page's other facts (who runs it, its weeks) aren't the form's to send to the browser. */}
      <SocialForm
        mode="edit"
        clubCourts={courtList.courts}
        courtClashes={social.courtClashes}
        socialId={social.id}
        social={{
          name: social.name,
          weekday: social.weekday,
          startTime: social.startTime,
          endTime: social.endTime,
          roundMinutes: social.roundMinutes,
          courts: social.courts,
          format: social.format,
          riverStart: social.riverStart,
          singles: social.singles,
          minLevel: social.minLevel,
          maxLevel: social.maxLevel,
          gender: social.gender,
          invitationOnly: social.invitationOnly,
          keepScores: social.keepScores,
          ratingWeight: social.ratingWeight,
          drawsUseSocialRating: social.drawsUseSocialRating,
        }}
      />
    </PageColumn>
  );
}
