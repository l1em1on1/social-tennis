// For `SocialListPlanner` alone, so not an entry of its own ("use client").
import type { ReactNode } from "react";
import { useSortable } from "@dnd-kit/react/sortable";
import { Badge } from "@/components/ui/badge";
import { SortToggle } from "@/components/ui/drag-sort";
import { IconButton } from "@/components/ui/icon-button";
import { Icon } from "@/components/ui/icons";
import type { components } from "@/lib/api/schema";
import { cx } from "@/lib/cx";

type Entry = components["schemas"]["SocialListEntry"];

/**
 * "L3 · F · R1800 · here 1823 (14 games) · singles" as shown, and the same in
 * words for a screen reader. Never an email.
 */
function detailsOf(entry: Entry): { shown: string[]; said: string[] } {
  const shown: string[] = [];
  const said: string[] = [];
  const add = (seen: string, heard = seen): void => {
    shown.push(seen);
    said.push(heard);
  };
  const { details } = entry;
  if (entry.guest) add("Guest");
  else if (details)
    add(details.level === null ? "No level" : `L${details.level}`, details.level === null ? "No level" : `Level ${details.level}`);
  if (details?.gender) add(details.gender === "Female" ? "F" : "M", details.gender);
  if (details) add(`R${details.rating}`, `Rating ${details.rating}`);
  if (details && entry.socialRating !== null) {
    const games = `${details.socialGames} ${details.socialGames === 1 ? "game" : "games"}`;
    add(`here ${entry.socialRating} (${games})`, `Rating in this social ${entry.socialRating} from ${games}`);
  }
  if (entry.happyToPlaySingles) add("singles", "happy to play singles");
  return { shown, said };
}

export const toggleId = (entryId: string): string => `list-${entryId}`;

/**
 * All but Take off is one toggle, to drag or to tap. Heard as the name first,
 * then its place, so a speech command that says the name finds it.
 */
export function SocialListRow({
  entry,
  index,
  waiting,
  editable,
  picked,
  onTap,
  onTakeOff,
}: {
  entry: Entry;
  index: number;
  waiting: boolean;
  editable: boolean;
  picked: boolean;
  onTap: () => void;
  onTakeOff: () => void;
}): ReactNode {
  const { ref, handleRef, isDragging } = useSortable({ id: entry.id, index, disabled: !editable });
  const { shown, said } = detailsOf(entry);
  const content = (
    <>
      <span aria-hidden="true" className="w-6 shrink-0 text-right text-sm text-fg-muted tabular-nums group-aria-pressed:text-ball-fg">
        {index + 1}
      </span>
      {editable && <Icon name="grip" className="size-4 text-fg-muted group-aria-pressed:text-ball-fg" />}
      <span className="min-w-0 flex-1 pl-1">
        <span className="block font-semibold break-words">
          {/* Heard in one piece: a name and a hidden ", place 3" beside it would be heard with a gap between. */}
          <span aria-hidden="true">{entry.name}</span>
          <span className="sr-only">
            {entry.name}, place {index + 1}
          </span>{" "}
          {entry.details?.genderUnset && <Badge tone="warning">Gender not set</Badge>}
        </span>
        {(shown.length > 0 || waiting) && (
          <span className="block text-sm break-words text-fg-muted group-aria-pressed:text-ball-fg">
            <span aria-hidden="true">
              {shown.join(" · ")}
              {waiting && (
                <>
                  {shown.length > 0 && " · "}
                  <span className="font-semibold text-fg group-aria-pressed:text-ball-fg">waiting</span>
                </>
              )}
            </span>
            <span className="sr-only">{[...said, ...(waiting ? ["waiting"] : [])].join(", ")}</span>
          </span>
        )}
      </span>
    </>
  );
  return (
    <li ref={ref} className={cx("flex items-center gap-1 py-1", isDragging && "rounded-md bg-surface shadow-card")}>
      {editable ? (
        <>
          <SortToggle id={toggleId(entry.id)} handleRef={handleRef} picked={picked} onTap={onTap}>
            {content}
          </SortToggle>
          <IconButton icon="personMinus" tone="danger" label={`Take off ${entry.name}`} aria-haspopup="dialog" onClick={onTakeOff} />
        </>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-1 py-1">{content}</div>
      )}
    </li>
  );
}
