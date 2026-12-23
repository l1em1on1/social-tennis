import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageColumn } from "@/components/shell/page-column";
import { BackLink } from "@/components/ui/back-link";
import { clubHref } from "@/lib/club";
import { SocialForm } from "@/components/social-form";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { managedClubs } from "@/lib/managed-clubs";
import { getViewer } from "@/lib/viewer";
import { PageTitle } from "@/components/shell/page-title";

export const metadata: Metadata = { title: "New social" };

/** A new Social, for the Club named in `?club=`: its managers and Social managers create one there. */
export default async function NewSocialPage({ searchParams }: PageProps<"/manage/socials/new">): Promise<ReactNode> {
  const [api, { club: clubId }] = await Promise.all([apiWithSession(), searchParams]);
  // Read before the viewer and their Clubs say whether to show it: the API refuses it to anyone it isn't for.
  const [viewer, clubs, courts] = await Promise.all([
    getViewer(),
    managedClubs(),
    isId(clubId) ? api.GET("/clubs/{clubId}/courts", { params: { path: { clubId } } }) : null,
  ]);
  if (!viewer.manages) {
    notFound();
  }

  // A League manager there can't create one: the API would refuse the form.
  const club = clubs.find(({ id }) => id === clubId);
  if (!club?.canCreateSocials) {
    notFound();
  }
  const courtList = courts?.data;
  if (!courtList) {
    throw new Error(`GET /clubs/${club.id}/courts failed`);
  }

  return (
    <PageColumn>
      <BackLink href={clubHref(club.id)}>Back to Manage</BackLink>
      <div>
        <PageTitle>New social</PageTitle>
        <p className="text-fg-muted">{club.name}</p>
      </div>
      <p className="text-sm">
        A social runs every week on its day, until you end it. Its first week is open for replies as soon as it&apos;s created.
      </p>
      <SocialForm mode="create" clubId={club.id} clubCourts={courtList.courts} />
    </PageColumn>
  );
}
