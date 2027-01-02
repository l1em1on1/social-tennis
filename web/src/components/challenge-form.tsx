"use client";

import { useActionState, useState, type ReactNode } from "react";
import { ChallengePlayerPick } from "@/components/challenge-player-pick";
import { ChallengeWhenFields } from "@/components/challenge-when-fields";
import { ScoreFormatChoices } from "@/components/league-setup-sections";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { HiddenFields } from "@/components/ui/hidden-fields";
import { ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import { createChallenge } from "@/lib/actions/challenges";
import type { components } from "@/lib/api/schema";
import { keepEntries } from "@/lib/keep-entries";
import { challengeWords } from "@/words/challenges";

type Schemas = components["schemas"];

export function ChallengeForm({
  clubId,
  playerId,
  first,
  today,
  lastDay,
  canCount,
}: {
  clubId: string;
  playerId: string;
  /** The members offered before a name is typed. */
  first: Schemas["ChallengeCandidate"][];
  today: string;
  lastDay: string;
  /** Whether the Club lets challenges count towards ratings. */
  canCount: boolean;
}): ReactNode {
  const words = challengeWords.form;
  const [state, formAction] = useActionState(createChallenge, { errors: {} });
  const [format, setFormat] = useState<"Singles" | "Doubles">("Singles");
  const [scoring, setScoring] = useState<"Sets" | "Games">("Sets");
  const [kind, setKind] = useState<Schemas["ChallengeKind"]>("Friendly");
  const error = (field: string): string | undefined => state.errors[field]?.join(" ");
  const pick = (name: string, label: string): ReactNode => (
    <ChallengePlayerPick name={name} label={label} clubId={clubId} playerId={playerId} first={first} error={error(name)} />
  );

  return (
    <form action={formAction} onReset={keepEntries} className="flex flex-col gap-5">
      <HiddenFields fields={{ clubId, playerId }} />
      {Object.keys(state.errors).length > 0 && <ErrorState title={words.failed} description={error("form") ?? words.fix} />}

      <ChoiceGroup
        name="format"
        legend={words.format}
        value={format}
        onChange={setFormat}
        choices={[
          { value: "Singles", label: words.singles },
          { value: "Doubles", label: words.doubles },
        ]}
      />
      {format === "Doubles" && pick("partnerId", words.partner)}
      {pick("opponentId", format === "Singles" ? words.opponent : words.firstOpponent)}
      {format === "Doubles" && pick("secondOpponentId", words.secondOpponent)}

      <ChallengeWhenFields firstDay={today} lastDay={lastDay} error={error} />

      <ChoiceGroup
        name="scoring"
        legend={words.scoring}
        value={scoring}
        onChange={setScoring}
        choices={[
          { value: "Sets", label: words.sets },
          { value: "Games", label: words.games },
        ]}
        hint={scoring === "Games" ? words.gamesHint : undefined}
      />
      {scoring === "Sets" && <ScoreFormatChoices error={error} />}

      <ChoiceGroup
        name="kind"
        legend={words.kind}
        value={kind}
        onChange={setKind}
        choices={[
          { value: "Counts" as const, label: challengeWords.kind.Counts },
          { value: "Friendly" as const, label: challengeWords.kind.Friendly },
          { value: "Private" as const, label: challengeWords.kind.Private },
        ].filter(({ value }) => canCount || value !== "Counts")}
        hint={words.kindHint[kind]}
      />

      <SubmitButton fullWidth pendingLabel={words.sending}>
        {words.send}
      </SubmitButton>
      <p className="text-sm text-fg-muted">{words.everyone}</p>
    </form>
  );
}
