import { courtWords } from "@/words/courts";
import type { ReactNode } from "react";
import { describeClosure, describeCourt, type SocialCourt } from "@/lib/social";

export function CourtList({ courts }: { courts: readonly SocialCourt[] }): ReactNode {
  if (courts.length === 0) return <>{courtWords.nonePicked}</>;
  return (
    <ol className="flex flex-col">
      {courts.map((court) => (
        <li key={court.id}>
          {describeCourt(court)}
          {court.closure && <span className="font-semibold"> · {courtWords.closed(describeClosure(court.closure))}</span>}
        </li>
      ))}
    </ol>
  );
}
