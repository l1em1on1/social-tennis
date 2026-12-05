import { describeCourt, type SocialCourt } from "@/lib/social";

/**
 * A Social's or a week's courts (#352), one a line, the top court first: "Court 6 · Astro · Lights", and "Closed" by
 * one it plays without.
 */
export function CourtList({ courts }: { courts: readonly SocialCourt[] }) {
  if (courts.length === 0) return <>None picked yet</>;
  return (
    <ol className="flex flex-col">
      {courts.map((court) => (
        <li key={court.id} className={court.closed ? "text-fg-muted" : undefined}>
          {describeCourt(court)}
          {court.closed && <span className="font-semibold"> · Closed</span>}
        </li>
      ))}
    </ol>
  );
}
