"use client";
import { leagueSetupWords } from "@/words/league-setup";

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
import { keepEntries } from "@/lib/keep-entries";
import type { LeagueStructure, LeagueType } from "@/lib/league";

const initialState: CreateLeagueState = { errors: {} };

/**
 * The rules the API enforces (`CreateLeagueRequest.Validator`) are mirrored in
 * its sections, so a Manager can't build a League it would refuse. Change one,
 * change the other. Every field is controlled: React resets a form's
 * uncontrolled fields when its action finishes, which would wipe them on a
 * refusal.
 */
export function LeagueSetupForm({ clubId, today }: { clubId: string; today: string }): ReactNode {
  const [state, formAction] = useActionState(createLeague, initialState);
  const [type, setType] = useState<LeagueType>("SinglesMixed");
  const [structure, setStructure] = useState<LeagueStructure>("Divisional");

  const error: ErrorOf = (field) => state.errors[field]?.join(" ");
  const refused = Object.values(state.errors).some((messages) => messages.length > 0);

  return (
    <form action={formAction} onReset={keepEntries} className="flex flex-col gap-5">
      <input type="hidden" name="clubId" value={clubId} />

      {refused && <ErrorState title={leagueSetupWords.failed} description={error("form") ?? leagueSetupWords.fix} />}

      <LeagueName error={error} />
      <TypeAndStructure type={type} structure={structure} onType={setType} onStructure={setStructure} error={error} />
      <LeagueDates today={today} error={error} />
      <StageLength structure={structure} error={error} />
      <DivisionChoices type={type} structure={structure} error={error} />
      <ScoreFormatChoices error={error} />
      <SubsAndConfirming error={error} />

      <SubmitButton fullWidth pendingLabel={leagueSetupWords.creating}>
        {leagueSetupWords.create}
      </SubmitButton>
      <p className="text-sm text-fg-muted">{leagueSetupWords.fixedFormat}</p>
    </form>
  );
}
