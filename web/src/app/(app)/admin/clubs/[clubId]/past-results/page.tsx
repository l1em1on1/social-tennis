import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PastResultsPreview, PastResultsSaved, PastResultsUploadForm } from "@/components/past-results";
import { PageTitle } from "@/components/shell/page-title";
import { Card } from "@/components/ui/card";
import { DoneState, ErrorState } from "@/components/ui/states";
import { BackLink } from "@/components/ui/back-link";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { getViewer } from "@/lib/viewer";
import { pastResultsNotices } from "./notices";

export const metadata: Metadata = { title: "Past results" };

/**
 * A Club's Past results, its games from before it used the app, which its ratings count (see CONTEXT.md). Admins
 * only, as on the Admin page: upload the Club's spreadsheet, look over what was read, then save it or discard it; and
 * remove what's saved.
 */
export default async function PastResultsPage({
  params,
  searchParams,
}: PageProps<"/admin/clubs/[clubId]/past-results">): Promise<ReactNode> {
  const [viewer, api, { clubId }, query] = await Promise.all([getViewer(), apiWithSession(), params, searchParams]);
  // Only an id goes into an API path (lib/ids.ts).
  if (!viewer.admin || !isId(clubId)) {
    notFound();
  }
  const [{ data: clubList }, { data: past, response }] = await Promise.all([
    api.GET("/clubs"),
    api.GET("/clubs/{clubId}/past-results", { params: { path: { clubId } } }),
  ]);
  const club = clubList?.clubs.find(({ id }) => id === clubId);
  if (response.status === 404 || (clubList && !club)) {
    notFound();
  }
  if (!club || !past) {
    throw new Error(`GET /clubs/${clubId}/past-results failed`);
  }
  const notice = pastResultsNotices.read(query);

  return (
    <>
      <BackLink href="/admin">Back to Admin</BackLink>
      <div>
        <PageTitle>Past results</PageTitle>
        <p className="text-fg-muted">{club.name}</p>
      </div>

      {notice?.kind === "refused" && <ErrorState {...notice.words} />}
      {notice?.kind === "done" && <DoneState tone="success">{notice.words}</DoneState>}

      {past.preview && <PastResultsPreview clubId={clubId} preview={past.preview} replaces={past.saved !== null} />}

      <PastResultsSaved clubId={clubId} saved={past.saved} />

      <Card title={past.saved ? "Upload new results" : "Upload results"}>
        <p className="mb-3 text-sm text-fg-muted">
          Results from before the club used the app count towards its ratings, in full, matched to members by name. Anyone who isn&apos;t a
          member counts as someone new.
        </p>
        <PastResultsUploadForm clubId={clubId} />
      </Card>
    </>
  );
}
