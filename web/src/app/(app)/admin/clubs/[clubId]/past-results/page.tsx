import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PastResultsPreview, PastResultsSaved, PastResultsUploadForm } from "@/components/past-results";
import { PageTitle } from "@/components/shell/page-title";
import { Card } from "@/components/ui/card";
import { DoneState, ErrorState } from "@/components/ui/states";
import { BackLink } from "@/components/ui/back-link";
import { apiWithSession } from "@/lib/api/server";
import { TextLink } from "@/components/ui/text-link";
import { pastResultsHref } from "@/lib/admin-href";
import { pastWords } from "@/words/past-results";
import { isId } from "@/lib/ids";
import { getViewer } from "@/lib/viewer";
import { pastResultsNotices } from "./notices";

export const metadata: Metadata = { title: "Past results" };

export default async function PastResultsPage({
  params,
  searchParams,
}: PageProps<"/admin/clubs/[clubId]/past-results">): Promise<ReactNode> {
  const [viewer, api, { clubId }, query] = await Promise.all([getViewer(), apiWithSession(), params, searchParams]);
  if (!viewer.admin || !isId(clubId)) {
    notFound();
  }
  const { socialId } = query;
  if (socialId !== undefined && !isId(socialId)) notFound();
  const [{ data: clubList }, { data: past, response }, { data: list }] = await Promise.all([
    api.GET("/clubs"),
    api.GET("/clubs/{clubId}/past-results", { params: { path: { clubId }, query: { socialId } } }),
    api.GET("/clubs/{clubId}/socials", { params: { path: { clubId } } }),
  ]);
  const club = clubList?.clubs.find(({ id }) => id === clubId);
  if (response.status === 404 || (clubList && !club)) {
    notFound();
  }
  if (!club || !past) {
    throw new Error(`GET /clubs/${clubId}/past-results failed`);
  }
  if (!list) throw new Error("Could not load the club's Socials");
  const social = list.socials.find((s) => s.id === socialId);
  if (socialId && !social) notFound();
  const notice = pastResultsNotices.read(query);

  return (
    <>
      <BackLink href="/admin">Back to Admin</BackLink>
      <div>
        <PageTitle>Past results</PageTitle>
        <p className="text-fg-muted">{club.name}</p>
        {list.socials.length > 0 && (
          <details key={socialId ?? "club"} className="mt-3">
            <summary className="min-h-11 cursor-pointer font-semibold">{pastWords.destination(social?.name)}</summary>
            <div className="flex flex-col">
              <TextLink href={pastResultsHref(clubId)}>{pastWords.club}</TextLink>
              {list.socials.map((item) => (
                <TextLink key={item.id} href={pastResultsHref(clubId, item.id)}>
                  {item.name}
                </TextLink>
              ))}
            </div>
          </details>
        )}
        {social && <p className="text-sm">{pastWords.explain(social.name)}</p>}
      </div>

      {notice?.kind === "refused" && <ErrorState {...notice.words} />}
      {notice?.kind === "done" && <DoneState tone="success">{notice.words}</DoneState>}

      {past.preview && <PastResultsPreview clubId={clubId} social={social} preview={past.preview} replaces={past.saved !== null} />}

      <PastResultsSaved clubId={clubId} social={social} saved={past.saved} />

      <Card title={past.saved ? "Upload new results" : "Upload results"}>
        {!social && (
          <p className="mb-3 text-sm text-fg-muted">
            Results from before the club used the app count towards its ratings, in full, matched to members by name. Anyone who isn&apos;t
            a member counts as someone new.
          </p>
        )}
        <PastResultsUploadForm clubId={clubId} social={social} />
      </Card>
    </>
  );
}
