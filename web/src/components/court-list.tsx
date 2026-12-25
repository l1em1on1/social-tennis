import type { ReactNode } from "react";
import { describeClosure, describeCourt, type SocialCourt } from "@/lib/social";

/**
 * A Social's or a week's courts, one a line, the top court first: "Court 6 · Astro · Lights", and, for its managers, the
 * closure one is in that day ("Closed 3–10 March"), which the week still plays on.
 */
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
