import type { ReactNode } from "react";
import { describeSnapshot } from "@/components/score-history";
import { ButtonLink } from "@/components/ui/button";
import { Note } from "@/components/ui/note";
import { SubmitButton } from "@/components/ui/submit-button";
import { acceptScore, confirmScore } from "@/lib/actions/games";
import type { components } from "@/lib/api/schema";
import { formatInstant } from "@/lib/dates";
import type { ScoreTurn } from "@/lib/game";
import { confirmScoreWords } from "@/words/game";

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
        {confirmation.answeredBy ? confirmScoreWords.confirmedBy(confirmation.answeredBy) : confirmScoreWords.settled}
      </p>
    );
  }
  if (confirmation.status === "Queried") return <Queried {...props} />;
  return turn === "Answer" ? <AskedYou {...props} /> : <WaitingForThem {...props} />;
}

function AskedYou({ confirmation, gameId, playerId, timeZone }: ScoreConfirmationProps): ReactNode {
  const words = confirmScoreWords.asked;
  return (
    <Note compact tone="warning" label={words.label}>
      <p className="font-semibold">{words.title}</p>
      <p>{words.deadline(formatInstant(confirmation.answerBy, timeZone))}</p>
      <Answer
        gameId={gameId}
        playerId={playerId}
        version={confirmation.version}
        action={confirmScore}
        pendingLabel={confirmScoreWords.confirming}
      >
        {words.confirm}
      </Answer>
      <ButtonLink href={`/games/${gameId}/score`} variant="secondary" fullWidth>
        {words.query}
      </ButtonLink>
    </Note>
  );
}

function WaitingForThem({ confirmation, sides, timeZone }: ScoreConfirmationProps): ReactNode {
  return (
    <p className="text-sm text-fg-muted">
      {confirmScoreWords.waiting({ side: sides[confirmation.askedSide - 1], until: formatInstant(confirmation.answerBy, timeZone) })}
    </p>
  );
}

function Queried({ confirmation, turn, gameId, playerId, sides }: ScoreConfirmationProps): ReactNode {
  const words = confirmScoreWords.queried;
  const { proposed, note, version } = confirmation;
  return (
    <Note compact tone="warning" label={words.label}>
      <p className="font-semibold">{words.title(confirmation.answeredBy)}</p>
      {proposed && <p className="font-mono">{describeSnapshot(proposed, sides, proposed.playedOn)}</p>}
      {note && <p>“{note}”</p>}
      <p>{words.hint}</p>
      {turn === "Decide" && (
        <Answer gameId={gameId} playerId={playerId} version={version} action={acceptScore} pendingLabel={confirmScoreWords.accepting}>
          {words.accept}
        </Answer>
      )}
      {turn === "Reconsider" && (
        <>
          <Answer
            gameId={gameId}
            playerId={playerId}
            version={version}
            action={confirmScore}
            pendingLabel={confirmScoreWords.confirming}
            secondary
          >
            {words.confirmAfterAll}
          </Answer>
          <ButtonLink href={`/games/${gameId}/score`} variant="secondary" fullWidth>
            {words.change}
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
