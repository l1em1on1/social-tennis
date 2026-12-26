import type { ReactNode } from "react";
import { describeClosure, describeCourt, type SocialCourt } from "@/lib/social";

export function CourtList({ courts }: { courts: readonly SocialCourt[] }): ReactNode {
  if (courts.length === 0) return <>None picked yet</>;
  return (
    <ol className="flex flex-col">
      {courts.map((court) => (
        <li key={court.id}>
          {describeCourt(court)}
          {court.closure && <span className="font-semibold"> · Closed {describeClosure(court.closure)}</span>}
        </li>
      ))}
    </ol>
  );
}
