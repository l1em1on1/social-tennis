"use client";

import { levelWords } from "@/words/members";
import { memberSearchWords } from "@/words/member-search";
import { createContext, useContext, type ReactNode } from "react";
import { LevelForm } from "@/components/level-form";
import { IconButton } from "@/components/ui/icon-button";
import { SheetDialog, useSheetFor } from "@/components/ui/sheet";

type Member = Parameters<typeof LevelForm>[0]["member"];

const OpenFor = createContext<((member: Member) => void) | null>(null);

/**
 * One sheet for a page of members, which each pencil (`LevelButton`) opens with
 * that member's values.
 */
export function LevelSheet({ view, children }: { view: string; children: ReactNode }): ReactNode {
  const { dialogRef, chosen: member, open } = useSheetFor<Member>();
  return (
    <OpenFor.Provider value={open}>
      {children}
      {/* Not just "Level", even closed: the page's filter is called that. */}
      <SheetDialog dialogRef={dialogRef} title={member ? levelWords.title(member.name) : levelWords.fallback}>
        {/* Keyed by what it edits, so a reopened sheet starts from the level saved, not the one last picked. */}
        {member && <LevelForm key={`${member.playerId}:${member.level}`} member={member} view={view} />}
      </SheetDialog>
    </OpenFor.Provider>
  );
}

export function LevelButton({ member }: { member: Member }): ReactNode {
  const open = useContext(OpenFor);
  return (
    <IconButton
      icon="pencil"
      word={memberSearchWords.level}
      label={levelWords.open(member.name)}
      aria-haspopup="dialog"
      onClick={() => open?.(member)}
    />
  );
}
