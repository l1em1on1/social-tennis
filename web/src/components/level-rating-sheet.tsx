"use client";

import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { LevelRatingForm } from "@/components/level-rating-form";
import { IconButton } from "@/components/ui/icon-button";
import { SheetDialog } from "@/components/ui/sheet";

type Member = Parameters<typeof LevelRatingForm>[0]["member"];

const OpenFor = createContext<((member: Member) => void) | null>(null);

/**
 * One level-and-rating sheet for a Club's members on Manage (#15), which each
 * member's pencil (`LevelRatingButton`) opens with that member's values. One
 * dialog, not one per member: Manage lists every member of a Club, and a
 * sheet each made the page heavy enough to slow under load.
 */
export function LevelRatingSheet({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [member, setMember] = useState<Member | null>(null);
  const open = (chosen: Member) => {
    // The sheet shows the chosen member before it opens, not the one before (react.dev, "flushSync").
    flushSync(() => setMember(chosen));
    ref.current?.showModal();
  };

  return (
    <OpenFor.Provider value={open}>
      {children}
      <SheetDialog dialogRef={ref} title={member ? `${member.name}'s level and rating` : "Level and rating"}>
        {/* Keyed by what it edits, so a reopened sheet starts from the values saved, not the ones last typed. */}
        {member && <LevelRatingForm key={`${member.playerId}:${member.level}:${member.rating}`} member={member} />}
      </SheetDialog>
    </OpenFor.Provider>
  );
}

/** A member's pencil, inside a `LevelRatingSheet`: opens it with their level and rating. */
export function LevelRatingButton({ member }: { member: Member }) {
  const open = useContext(OpenFor);
  return <IconButton icon="pencil" label={`Level and rating for ${member.name}`} aria-haspopup="dialog" onClick={() => open?.(member)} />;
}
