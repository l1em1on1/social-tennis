// For `CourtPicker` alone, so not an entry of its own ("use client").
import { courtName } from "@/words/courts";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { IconButton } from "@/components/ui/icon-button";
import { describeClosure, describeCourt, type ClubCourt } from "@/lib/social";

/** The button's id, for focus to follow a move. */
export const moveButtonId = (pickerId: string, courtId: string, direction: "up" | "down"): string => `${pickerId}-${courtId}-${direction}`;

function MoveButtons({
  pickerId,
  court,
  isTop,
  isLast,
  onMove,
}: {
  pickerId: string;
  court: ClubCourt;
  isTop: boolean;
  isLast: boolean;
  onMove: (by: -1 | 1) => void;
}): ReactNode {
  const name = courtName(court.number);
  return (
    <span className="flex shrink-0 gap-1">
      <IconButton
        id={moveButtonId(pickerId, court.id, "up")}
        icon="up"
        label={`Move ${name} up`}
        disabled={isTop}
        onClick={() => onMove(-1)}
      />
      <IconButton
        id={moveButtonId(pickerId, court.id, "down")}
        icon="down"
        label={`Move ${name} down`}
        disabled={isLast}
        onClick={() => onMove(1)}
      />
    </span>
  );
}

export function CourtRow({
  pickerId,
  court,
  closures,
  clash = null,
  checked,
  onToggle,
  move = null,
}: {
  pickerId: string;
  court: ClubCourt;
  /** To warn of. */
  closures: ClubCourt["closures"];
  /** In words. */
  clash?: string | null;
  checked: boolean;
  onToggle: (checked: boolean) => void;
  /** Null with nowhere to move it. */
  move?: { isTop: boolean; isLast: boolean; onMove: (by: -1 | 1) => void } | null;
}): ReactNode {
  const closedId = `${pickerId}-${court.id}-closed`;
  const clashId = `${pickerId}-${court.id}-clash`;
  const headsUps = [closures.length > 0 ? closedId : null, clash ? clashId : null].filter(Boolean).join(" ") || undefined;
  return (
    <li className="flex min-h-11 items-center justify-between gap-2 py-1">
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
        <label className="flex min-w-0 items-center gap-3">
          <input
            type="checkbox"
            checked={checked}
            onChange={(event) => onToggle(event.target.checked)}
            aria-describedby={headsUps}
            className="size-5 shrink-0 accent-[var(--color-accent)]"
          />
          <span>{describeCourt(court)}</span>
        </label>
        {closures.length > 0 && (
          <span id={closedId} className="flex flex-wrap gap-1">
            {closures.map((closure) => (
              <Badge key={closure.id} tone="warning">
                Closed {describeClosure(closure)}
              </Badge>
            ))}
          </span>
        )}
        {clash && (
          <span id={clashId} className="basis-full text-sm break-words text-fg-muted">
            {clash}
          </span>
        )}
      </span>
      {move && <MoveButtons pickerId={pickerId} court={court} {...move} />}
    </li>
  );
}
