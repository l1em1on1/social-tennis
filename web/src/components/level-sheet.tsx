"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useScripted } from "@/components/use-scripted";
import { LevelForm } from "@/components/level-form";
import { IconButton } from "@/components/ui/icon-button";
import { MemberAction } from "./member-sheets";
import { SheetDialog, useSheetFor } from "@/components/ui/sheet";

type Member = Parameters<typeof LevelForm>[0]["member"];

const OpenFor = createContext<{ open: (member: Member) => void; view: string } | null>(null);

/** One level sheet for a page of a Club's members, which each member's pencil (`LevelButton`) opens with that member's values. */
export function LevelSheet({ view, children }: { view: string; children: ReactNode }) {
  const { dialogRef, chosen: member, open } = useSheetFor<Member>();
  return (
    <OpenFor.Provider value={{ open, view }}>
      {children}
      {/* Not just "Level", even closed: the page's filter is called that. */}
      <SheetDialog dialogRef={dialogRef} title={member ? `${member.name}'s level` : "A member's level"}>
        {/* Keyed by what it edits, so a reopened sheet starts from the level saved, not the one last picked. */}
        {member && <LevelForm key={`${member.playerId}:${member.level}`} member={member} view={view} />}
      </SheetDialog>
    </OpenFor.Provider>
  );
}

/** A member's pencil, inside a `LevelSheet`: opens it with their level and rating from results. */
export function LevelButton({ member }: { member: Member }) {
  const sheet = useContext(OpenFor);
  if (!useScripted() && sheet)
    return (
      <MemberAction id={`level-${member.playerId}`} label={`Level for ${member.name}`}>
        <LevelForm member={member} view={sheet.view} />
      </MemberAction>
    );
  return <IconButton icon="pencil" label={`Level for ${member.name}`} aria-haspopup="dialog" onClick={() => sheet?.open(member)} />;
}
