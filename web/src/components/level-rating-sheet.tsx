"use client";

import { createContext, useContext, type ReactNode } from "react";
import { LevelRatingForm } from "@/components/level-rating-form";
import { IconButton } from "@/components/ui/icon-button";
import { SheetDialog, useSheetFor } from "@/components/ui/sheet";

type Member = Parameters<typeof LevelRatingForm>[0]["member"];

const OpenFor = createContext<((member: Member) => void) | null>(null);

/**
 * One level-and-rating sheet for a page of a Club's members, which each member's pencil (`LevelRatingButton`) opens
 * with that member's values.
 */
export function LevelRatingSheet({ view, children }: { view: string; children: ReactNode }) {
  const { dialogRef, chosen: member, open } = useSheetFor<Member>();
  return (
    <OpenFor.Provider value={open}>
      {children}
      <SheetDialog dialogRef={dialogRef} title={member ? `${member.name}'s level and rating` : "Level and rating"}>
        {/* Keyed by what it edits, so a reopened sheet starts from the values saved, not the ones last typed. */}
        {member && <LevelRatingForm key={`${member.playerId}:${member.level}:${member.rating}`} member={member} view={view} />}
      </SheetDialog>
    </OpenFor.Provider>
  );
}

/** A member's pencil, inside a `LevelRatingSheet`: opens it with their level and rating. */
export function LevelRatingButton({ member }: { member: Member }) {
  const open = useContext(OpenFor);
  return <IconButton icon="pencil" label={`Level and rating for ${member.name}`} aria-haspopup="dialog" onClick={() => open?.(member)} />;
}
