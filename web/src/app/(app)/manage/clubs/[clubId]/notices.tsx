import { addNotices, closureNotices, courtNotices } from "@/words/manage-notices";
import { competitionNotices, deletionWords } from "@/words/delete-competition";
import type { ReactNode } from "react";
import { DoneState, ErrorState } from "@/components/ui/states";
import { TextLink } from "@/components/ui/text-link";
import type { Query } from "@/lib/writes/core";

/**
 * A confirmation names who or what it's about, which travels beside it in the
 * URL: `?name=…&notice=add.added`.
 */
export function ClubNotice({ query }: { query: Query }): ReactNode {
  const add = addNotices.read(query);
  const courts = courtNotices.read(query);
  const closures = closureNotices.read(query);
  if (add?.kind === "refused") return <ErrorState {...add.words} />;
  if (courts?.kind === "refused") return <ErrorState {...courts.words} />;
  if (closures?.kind === "refused") return <ErrorState {...closures.words} />;

  const { name, court } = query;
  if (add?.code === "added" && typeof name === "string") return <DoneState>{add.words(name)}</DoneState>;
  if (add?.code === "invited") return <DoneState>{add.words}</DoneState>;
  const number = typeof court === "string" && /^\d{1,2}$/.test(court) ? Number(court) : null;
  if (courts && number !== null) return <DoneState>{courts.words(number)}</DoneState>;
  if (closures && number !== null) return <DoneState>{closures.words(number)}</DoneState>;
  return null;
}

export function CompetitionNotice({ query, clubId }: { query: Query; clubId: string }): ReactNode {
  const notice = competitionNotices.read(query);
  if (!notice) return null;
  if (notice.kind === "refused") return <ErrorState {...notice.words} />;
  return (
    <DoneState>
      {notice.words} {deletionWords.ratings}
      <br />
      <TextLink href={`/admin#ratings-${clubId}`}>{deletionWords.recalculate}</TextLink>
    </DoneState>
  );
}
