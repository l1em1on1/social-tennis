import { callWords as words } from "@/words/social-running";
import type { ReactNode } from "react";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { callForPlayers } from "@/lib/actions/social-weeks";
import type { components } from "@/lib/api/schema";
import { drawPlaces, waitingForDraw } from "@/lib/social";

type Week = components["schemas"]["GetSocialSessionResponse"];

/** The API refuses a call by the same rule (`CallForPlayers.HasRoomAsync`). */
function needsPlayers({ list, draw, courts }: Pick<Week, "list" | "draw" | "courts">): boolean {
  return (
    list.doublesCourts + list.singlesCourts < courts.length || (draw !== null && drawPlaces(draw).empty > waitingForDraw(list, draw).length)
  );
}

/** Behind a sheet, since it goes to everyone who could play. */
export function SocialCall({ socialId, week, ended }: { socialId: string; week: Week; ended: boolean }): ReactNode {
  if (ended || week.status !== "Open" || !needsPlayers(week)) return null;
  if (week.calledLately) {
    return <p className="text-sm text-fg-muted">{words.lately}</p>;
  }
  return (
    <Sheet title={words.title} trigger={words.trigger} triggerClassName="w-full">
      <p className="text-fg-muted">
        {words.who} {week.draw ? words.drawn : words.undrawn}
      </p>
      <form action={callForPlayers}>
        <input type="hidden" name="socialId" value={socialId} />
        <input type="hidden" name="date" value={week.date} />
        <SubmitButton fullWidth pendingLabel={words.asking}>
          {words.submit}
        </SubmitButton>
      </form>
    </Sheet>
  );
}
