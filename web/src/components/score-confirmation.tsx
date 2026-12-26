import type { ReactNode } from "react";
import { describeSnapshot } from "@/components/score-history";
import { ButtonLink } from "@/components/ui/button";
import { Note } from "@/components/ui/note";
import { SubmitButton } from "@/components/ui/submit-button";
import { acceptScore, confirmScore } from "@/lib/actions/games";
import type { components } from "@/lib/api/schema";
import { formatInstant } from "@/lib/dates";
import type { ScoreTurn } from "@/lib/game";

type Confirmation = components["schemas"]["GameScoreConfirmation"];

interface ScoreConfirmationProps {
  gameId: string;
  confirmation: Confirmation;
  /** The Acting Player's. */
  turn: ScoreTurn | null;
  playerId: string | undefined;
  sides: [string, string];
  timeZone: string;
}

/** Not a live region: it says how things stand when the page loads. */
export function ScoreConfirmation(props: ScoreConfirmationProps): ReactNode {
  const { confirmation, turn } = props;
  if (confirmation.status === "Confirmed") {
    return (
      <p className="text-sm text-fg-muted">
        {confirmation.answeredBy ? `✓ Confirmed by ${confirmation.answeredBy}.` : "✓ Settled by a manager."}
      </p>
    );
  }
  if (confirmation.status === "Queried") return <Queried {...props} />;
  return turn === "Answer" ? <AskedYou {...props} /> : <WaitingForThem {...props} />;
}

function AskedYou({ confirmation, gameId, playerId, timeZone }: ScoreConfirmationProps): ReactNode {
  return (
    <Note compact tone="warning" label="Confirm the score">
      <p className="font-semibold">Is this score right?</p>
      <p>If you don&apos;t answer by {formatInstant(confirmation.answerBy, timeZone)}, it stands.</p>
      <Answer gameId={gameId} playerId={playerId} version={confirmation.version} action={confirmScore} pendingLabel="Confirming…">
        Yes, confirm it
      </Answer>
      <ButtonLink href={`/games/${gameId}/score`} variant="secondary" fullWidth>
        No, I have a different score
      </ButtonLink>
    </Note>
  );
}

function WaitingForThem({ confirmation, sides, timeZone }: ScoreConfirmationProps): ReactNode {
  return (
    <p className="text-sm text-fg-muted">
      Waiting for {sides[confirmation.askedSide - 1]} to confirm it. With no answer by {formatInstant(confirmation.answerBy, timeZone)}, it
      stands.
    </p>
  );
}

function Queried({ confirmation, turn, gameId, playerId, sides }: ScoreConfirmationProps): ReactNode {
  const { proposed, note, version } = confirmation;
  return (
    <Note compact tone="warning" label="Score queried">
      <p className="font-semibold">{confirmation.answeredBy ?? "The other side"} has a different score</p>
      {proposed && <p className="font-mono">{describeSnapshot(proposed, sides, proposed.playedOn)}</p>}
      {note && <p>“{note}”</p>}
      <p>The score above counts until this is settled. If you can&apos;t agree, a manager decides.</p>
      {turn === "Decide" && (
        <Answer gameId={gameId} playerId={playerId} version={version} action={acceptScore} pendingLabel="Accepting…">
          Accept their score
        </Answer>
      )}
      {turn === "Reconsider" && (
        <>
          <Answer gameId={gameId} playerId={playerId} version={version} action={confirmScore} pendingLabel="Confirming…" secondary>
            Confirm the score above after all
          </Answer>
          <ButtonLink href={`/games/${gameId}/score`} variant="secondary" fullWidth>
            Change what you said
          </ButtonLink>
        </>
      )}
    </Note>
  );
}

function Answer({
  gameId,
  playerId,
  version,
  action,
  pendingLabel,
  secondary = false,
  children,
}: {
  gameId: string;
  playerId: string | undefined;
  version: number;
  action: (formData: FormData) => Promise<void>;
  pendingLabel: string;
  secondary?: boolean;
  children: ReactNode;
}): ReactNode {
  return (
    <form action={action} className="mt-1">
      <input type="hidden" name="gameId" value={gameId} />
      <input type="hidden" name="playerId" value={playerId} />
      <input type="hidden" name="version" value={version} />
      <SubmitButton variant={secondary ? "secondary" : "primary"} fullWidth pendingLabel={pendingLabel}>
        {children}
      </SubmitButton>
    </form>
  );
}
