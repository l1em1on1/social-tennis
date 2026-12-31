import { socialWords as words } from "@/words/socials";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import type { components } from "@/lib/api/schema";

/** The API leaves out one with no scored game there. */
export function SocialRatingCard({
  ratings,
  membersSee,
}: {
  ratings: components["schemas"]["YourSocialRating"][];
  membersSee: boolean;
}): ReactNode {
  if (ratings.length === 0) return null;
  return (
    <Card title={ratings.length === 1 ? words.rating : words.ratings}>
      <ul aria-label={words.ratings} className="divide-y divide-border">
        {ratings.map((player) => (
          <li key={player.playerId} className="flex items-baseline justify-between gap-3 py-1.5">
            <span className="min-w-0 font-medium break-words">{player.name}</span>{" "}
            <span className="shrink-0 text-right">
              <span className="font-semibold tabular-nums">{player.rating}</span>{" "}
              <span className="text-sm text-fg-muted">{words.fromGames(player.games)}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-fg-muted">
        {words.ratingHint} {membersSee ? words.ratingSeen.byMembers : words.ratingSeen.byManagers}
      </p>
    </Card>
  );
}
