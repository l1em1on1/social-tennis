import type { ReactNode } from "react";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { callForPlayers } from "@/lib/actions/socials";
import type { components } from "@/lib/api/schema";
import { drawPlaces, waitingForDraw } from "@/lib/social";

type Week = components["schemas"]["GetSocialSessionResponse"];

/**
 * Whether a week has room nobody is waiting for: a court its list doesn't fill, or an empty place in its draw. The API
 * refuses a call by the same rule (`CallForPlayers.HasRoomAsync`).
 */
function needsPlayers({ list, draw, courts }: Pick<Week, "list" | "draw" | "courts">): boolean {
  return (
    list.doublesCourts + list.singlesCourts < courts.length || (draw !== null && drawPlaces(draw).empty > waitingForDraw(list, draw).length)
  );
}

/**
 * Calling for players, for whoever runs a week that's taking replies and has room (`needsPlayers`). It's behind a
 * sheet, since it goes to everyone who could play; once sent, it says so instead until they can call again.
 */
export function SocialCall({ socialId, week, ended }: { socialId: string; week: Week; ended: boolean }): ReactNode {
  if (ended || week.status !== "Open" || !needsPlayers(week)) return null;
  if (week.calledLately) {
    return <p className="text-sm text-fg-muted">The call for players has gone out. Still short in a few hours? You can call again then.</p>;
  }
  return (
    <Sheet title="Call for players?" trigger="Call for players" triggerClassName="w-full">
      <p className="text-fg-muted">
        We&apos;ll ask everyone this social is for who hasn&apos;t said In or Out.{" "}
        {week.draw
          ? "The draw's made, so whoever says In waits until you give them a place."
          : "Whoever says In goes on the list, as usual."}
      </p>
      <form action={callForPlayers}>
        <input type="hidden" name="socialId" value={socialId} />
        <input type="hidden" name="date" value={week.date} />
        <SubmitButton fullWidth pendingLabel="Asking…">
          Ask them
        </SubmitButton>
      </form>
    </Sheet>
  );
}
