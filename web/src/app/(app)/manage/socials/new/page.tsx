import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageColumn } from "@/components/shell/page-column";
import { SocialForm } from "@/components/social-form";
import { apiWithSession } from "@/lib/api/server";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "New social" };

/** A new Social (#15), for the Club named in `?club=`: its managers and Social managers create one there. */
export default async function NewSocialPage({ searchParams }: PageProps<"/manage/socials/new">) {
  const [viewer, api, { club: clubId }] = await Promise.all([getViewer(), apiWithSession(), searchParams]);
  if (!viewer.manages) {
    notFound();
  }

  const { data: clubList } = await api.GET("/clubs");
  if (!clubList) {
    throw new Error("GET /clubs failed");
  }
  // A League manager there can't create one: the API would refuse the form.
  const club = clubList.clubs.find((candidate) => candidate.id === clubId);
  if (!club?.canCreateSocials) {
    notFound();
  }
  // The Club's courts, to pick the Social's from (#352).
  const { data: courtList } = await api.GET("/clubs/{clubId}/courts", { params: { path: { clubId: club.id } } });
  if (!courtList) {
    throw new Error(`GET /clubs/${club.id}/courts failed`);
  }

  return (
    <PageColumn>
      <div>
        <h1 className="text-4xl leading-none font-black">New social</h1>
        <p className="text-fg-muted">{club.name}</p>
      </div>
      <p className="text-sm">
        A social runs every week on its day, until you end it. Its first week is open for replies as soon as it&apos;s created.
      </p>
      <SocialForm mode="create" clubId={club.id} clubCourts={courtList.courts} />
    </PageColumn>
  );
}
