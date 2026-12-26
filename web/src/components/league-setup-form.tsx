"use client";

import { useActionState, useState, type ReactNode } from "react";
import {
  DivisionChoices,
  type ErrorOf,
  LeagueDates,
  LeagueName,
  ScoreFormatChoices,
  StageLength,
  SubsAndConfirming,
  TypeAndStructure,
} from "@/components/league-setup-sections";
import { ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import { createLeague, type CreateLeagueState } from "@/lib/actions/leagues";
import type { LeagueStructure, LeagueType } from "@/lib/league";

const initialState: CreateLeagueState = { errors: {} };

/**
 * The rules the API enforces (`CreateLeagueRequest.Validator`) are mirrored
 * here, so a Manager can't build a League it would refuse. Change one, change
 * the other. Every field, here and in its sections, is controlled: React resets
 * a form's uncontrolled fields when its action finishes, which would wipe them
 * on a refusal.
 */
export function LeagueSetupForm({ clubId, today }: { clubId: string; today: string }): ReactNode {
  const [state, formAction] = useActionState(createLeague, initialState);
  const [type, setType] = useState<LeagueType>("SinglesMixed");
  const [structure, setStructure] = useState<LeagueStructure>("Divisional");

  const error: ErrorOf = (field) => state.errors[field]?.join(" ");
  const refused = Object.values(state.errors).some((messages) => messages.length > 0);

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <input type="hidden" name="clubId" value={clubId} />

      {refused && (
        <ErrorState title="That league wasn't created" description={error("form") ?? "Fix the fields marked below and try again."} />
      )}

      <LeagueName error={error} />
      <TypeAndStructure type={type} structure={structure} onType={setType} onStructure={setStructure} error={error} />
      <LeagueDates today={today} error={error} />
      <StageLength structure={structure} error={error} />
      <DivisionChoices type={type} structure={structure} error={error} />
      <ScoreFormatChoices error={error} />
      <SubsAndConfirming error={error} />

      <SubmitButton fullWidth pendingLabel="Creating…">
        Create League
      </SubmitButton>
      <p className="text-sm text-fg-muted">The type and format can&apos;t be changed after the League is created.</p>
    </form>
  );
}
