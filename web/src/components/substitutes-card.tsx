import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import { Field } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { nameSubstitute, removeSubstitute } from "@/lib/actions/games";
import { subWords } from "@/words/game";

export interface SubPlayer {
  playerId: string;
  name: string;
}

export interface NamedSub {
  replacedPlayerId: string;
  replaced: string;
  substitute: string;
  /**
   * Someone on that Side, or the League's manager, before the Game has a score.
   */
  canRemove: boolean;
}

/**
 * A sub plays at once, with nothing to accept. Who may stand in is agreed
 * outside the app, so the form only says who.
 */
export function SubstitutesCard({
  gameId,
  playerId,
  named,
  replaceable,
  candidates,
}: {
  gameId: string;
  /** Null when the League's manager acts. */
  playerId: string | null;
  /** Those the viewer may take out: the page lists every sub for everyone. */
  named: NamedSub[];
  /** From the viewer's side; empty when naming isn't offered. */
  replaceable: SubPlayer[];
  /** Null when naming isn't offered. */
  candidates: SubPlayer[] | null;
}): ReactNode {
  const naming = candidates !== null && replaceable.length > 0;
  const forYou = playerId !== null && replaceable.length === 1 && replaceable[0].playerId === playerId;
  return (
    <Card title={subWords.title} aria-label={subWords.label}>
      <div className="flex flex-col gap-4 text-sm">
        {named.length > 0 && (
          <ul aria-label={subWords.named} className="flex flex-col gap-2">
            {named.map((sub) => (
              <li key={sub.replacedPlayerId} className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 break-words">
                  <strong>{sub.substitute}</strong>, {subWords.subFor(sub.replaced)}
                </span>
                {sub.canRemove && (
                  <form action={removeSubstitute}>
                    <input type="hidden" name="gameId" value={gameId} />
                    {playerId && <input type="hidden" name="playerId" value={playerId} />}
                    <input type="hidden" name="replacedPlayerId" value={sub.replacedPlayerId} />
                    <SubmitButton variant="secondary" pendingLabel={subWords.takeOut.pending} aria-label={subWords.takeOut.label(sub)}>
                      {subWords.takeOut.submit}
                    </SubmitButton>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}

        {naming && (
          <>
            <p className="text-fg-muted">{forYou ? subWords.intro.forYou : subWords.intro.forAnyone}</p>
            <Sheet title={subWords.pick} trigger={subWords.pick}>
              <form action={nameSubstitute} className="flex flex-col gap-3">
                <input type="hidden" name="gameId" value={gameId} />
                {playerId && <input type="hidden" name="playerId" value={playerId} />}
                {replaceable.length === 1 ? (
                  <input type="hidden" name="replacedPlayerId" value={replaceable[0].playerId} />
                ) : (
                  <fieldset className="flex flex-col gap-1">
                    <legend className="mb-1 font-medium">{subWords.whoCant}</legend>
                    {replaceable.map((player) => (
                      <label key={player.playerId} className="flex min-h-11 items-center gap-3">
                        <input
                          type="radio"
                          name="replacedPlayerId"
                          value={player.playerId}
                          defaultChecked={player.playerId === playerId}
                          required
                          className="size-5 accent-[var(--color-accent)]"
                        />
                        {player.playerId === playerId ? subWords.you(player.name) : player.name}
                      </label>
                    ))}
                  </fieldset>
                )}
                <Field id={`sub-for-${gameId}`} label={forYou ? subWords.who.forYou : subWords.who.instead} hint={subWords.who.hint}>
                  {(control) => (
                    <Combobox
                      {...control}
                      name="substituteId"
                      listLabel={subWords.who.list}
                      placeholder={subWords.who.placeholder}
                      options={(candidates ?? []).map((candidate) => ({ value: candidate.playerId, label: candidate.name }))}
                    />
                  )}
                </Field>
                <SubmitButton fullWidth pendingLabel={subWords.pending}>
                  {subWords.submit}
                </SubmitButton>
                <p className="text-xs text-fg-muted">{subWords.hint}</p>
              </form>
            </Sheet>
          </>
        )}
      </div>
    </Card>
  );
}
