import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import type { components } from "@/lib/api/schema";

/**
 * On a Social's page, the member's own Players' ratings in it, each with how many games it's from. Nothing until one of
 * them has a game there with a score: the API leaves the others out.
 */
export function SocialRatingCard({ ratings }: { ratings: components["schemas"]["YourSocialRating"][] }): ReactNode {
  if (ratings.length === 0) return null;
  return (
    <Card title={ratings.length === 1 ? "Your rating here" : "Your ratings here"}>
      <ul aria-label="Your ratings here" className="divide-y divide-border">
        {ratings.map((player) => (
          <li key={player.playerId} className="flex items-baseline justify-between gap-3 py-1.5">
            <span className="min-w-0 font-medium break-words">{player.name}</span>{" "}
            <span className="shrink-0 text-right">
              <span className="font-semibold tabular-nums">{player.rating}</span>{" "}
              <span className="text-sm text-fg-muted">
                from {player.games} {player.games === 1 ? "game" : "games"}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-fg-muted">
        From this social&apos;s scores alone, worked out afresh every night. Everyone who sees its lists sees the number by the name.
      </p>
    </Card>
  );
}
