"use client";

import type { ReactNode } from "react";
import { DragDropProvider } from "@dnd-kit/react";
import { type DrawnPlaces, Maybes, type Places, TakeOffSheet, WhoPlays } from "@/components/social-list-planner-sections";
import { SocialListRow } from "@/components/social-list-row";
import { DRAG_SENSORS } from "@/components/ui/drag-sort";
import { PickBar } from "@/components/ui/pick-bar";
import { useSheetFor } from "@/components/ui/sheet";
import { useSocialListOrder } from "@/components/use-social-list-order";
import type { components } from "@/lib/api/schema";
import { placesOf, type SocialSingles } from "@/lib/social";

type Entry = components["schemas"]["SocialListEntry"];

/**
 * Once the draw's made, the draw says who plays: those with a place in it are
 * the top of the list (the API's follow step), so the line between playing and
 * waiting is the draw's, not the courts' cut. An empty place is filled on the
 * draw (`SocialDraw`), not here. With a draw, a move across its line hands that
 * place on in every round.
 */
export function SocialListPlanner({
  socialId,
  date,
  courts,
  singles,
  ins,
  maybes,
  cut,
  drawn = null,
  editable,
  over = false,
  off = false,
}: {
  socialId: string;
  date: string;
  courts: number;
  singles: SocialSingles;
  /** Top first: `playing`, then `waiting`. */
  ins: Entry[];
  maybes: Entry[];
  /** As the API cut them, for a list its managers can't change. */
  cut: Places;
  /** Once there's a draw. */
  drawn?: DrawnPlaces | null;
  editable: boolean;
  /** Under way or played, so replies are closed: nothing is "yet". */
  over?: boolean;
  /** Its Ins are kept for its coming back, with nobody playing or waiting. */
  off?: boolean;
}): ReactNode {
  // Who plays in an order: the draw's places from the top, once there's a draw; before one, the courts' cut as the API
  // makes it, worked out again whenever its managers can sort it.
  function placesIn(order: Entry[]): Places {
    if (drawn) return { ...drawn, playing: drawn.places - drawn.empty };
    if (!editable) return cut;
    return placesOf(
      singles,
      courts,
      order.map((entry) => entry.happyToPlaySingles),
    );
  }

  const list = useSocialListOrder({
    socialId,
    date,
    ins,
    playingIn: (order) => placesIn(order).playing,
    drawn: drawn !== null,
  });
  const { ordered, drag, announcement } = list;
  const { dialogRef: sheet, chosen: leaving, open: takeOff } = useSheetFor<Entry>();
  const places = placesIn(ordered);
  // An order may have fewer names than the draw has places.
  const playing = Math.min(places.playing, ordered.length);
  const statusId = `list-status-${date}`;

  return (
    // Escape unpicks, wherever focus is in the list, the pinned bar's Cancel too.
    <div className="flex flex-col gap-3" onKeyDown={editable ? list.escape : undefined}>
      <WhoPlays
        listed={ordered.length}
        playing={playing}
        places={places}
        courts={courts}
        singles={singles}
        drawn={drawn}
        over={over}
        off={off}
      />
      {drawn && editable && playing > 0 && ordered.length > playing && (
        <p className="text-sm">
          The draw follows the list: move someone down to waiting, and whoever moves up takes their place in every round.
        </p>
      )}

      {ordered.length > 0 && (
        <DragDropProvider sensors={DRAG_SENSORS} plugins={drag.plugins} onDragStart={drag.start} onDragEnd={list.drop}>
          {drag.followPointer}
          <ol aria-label="On the list" aria-busy={list.saving || undefined} className="divide-y divide-border">
            {ordered.map((entry, index) => (
              <SocialListRow
                key={entry.id}
                entry={entry}
                index={index}
                waiting={!off && index >= places.playing}
                editable={editable}
                picked={index === list.pickedAt}
                onTap={() => !drag.dragging() && list.tap(index)}
                onTakeOff={() => takeOff(entry)}
              />
            ))}
          </ol>
        </DragDropProvider>
      )}

      {maybes.length > 0 && <Maybes maybes={maybes} editable={editable} onTakeOff={takeOff} />}

      <p id={statusId} role="status" className="sr-only">
        {announcement}
      </p>
      {editable && list.pickedAt >= 0 && (
        <PickBar statusId={statusId} {...list.pickBar}>
          {announcement}
        </PickBar>
      )}

      {editable && <TakeOffSheet sheet={sheet} leaving={leaving} socialId={socialId} date={date} over={over} />}
    </div>
  );
}
