import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import { Field } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { nameSubstitute, removeSubstitute } from "@/lib/actions/games";

export interface SubPlayer {
  playerId: string;
  name: string;
}

export interface NamedSub {
  replacedPlayerId: string;
  replaced: string;
  substitute: string;
  /** Whoever views it may take them out: someone on that Side, or the League's manager, before the Game has a score. */
  canRemove: boolean;
}

/**
 * A League Game's subs, on its Match screen, for whoever may name one: a regular Player of the Game for their own
 * Side, or the League's manager for either. A sub plays at once, with nothing to accept, and the Team is the same for
 * every other Game. Who may stand in is agreed outside the app, so the form, in a sheet as most Games need none, only
 * says who.
 */
export function SubstitutesCard({
  gameId,
  playerId,
  named,
  replaceable,
  candidates,
}: {
  gameId: string;
  /** The Acting Player, a regular of the Game; null when the League's manager acts. */
  playerId: string | null;
  /** Who stands in already, and for whom: those the viewer may take out (the page lists every sub for everyone). */
  named: NamedSub[];
  /** The regulars a sub could play for, from the viewer's side; empty when naming isn't offered. */
  replaceable: SubPlayer[];
  /** Club members who could stand in; null when naming isn't offered. */
  candidates: SubPlayer[] | null;
}): ReactNode {
  const naming = candidates !== null && replaceable.length > 0;
  const forYou = playerId !== null && replaceable.length === 1 && replaceable[0].playerId === playerId;
  return (
    <Card title="Can't make it?" aria-label="Subs">
      <div className="flex flex-col gap-4 text-sm">
        {named.length > 0 && (
          <ul aria-label="Subs in this game" className="flex flex-col gap-2">
            {named.map((sub) => (
              <li key={sub.replacedPlayerId} className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 break-words">
                  <strong>{sub.substitute}</strong>, sub for {sub.replaced}
                </span>
                {sub.canRemove && (
                  <form action={removeSubstitute}>
                    <input type="hidden" name="gameId" value={gameId} />
                    {playerId && <input type="hidden" name="playerId" value={playerId} />}
                    <input type="hidden" name="replacedPlayerId" value={sub.replacedPlayerId} />
                    <SubmitButton
                      variant="secondary"
                      pendingLabel="Taking out…"
                      aria-label={`Take out ${sub.substitute}, sub for ${sub.replaced}`}
                    >
                      Take out
                    </SubmitButton>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}

        {naming && (
          <>
            <p className="text-fg-muted">
              {forYou
                ? "Someone from the club can play this game for you. Sort it out with them first, then pick them here."
                : "Someone from the club can play this game for a player who can't make it. Sort it out with them first, then pick them here."}
            </p>
            <Sheet title="Pick a sub" trigger="Pick a sub">
              <form action={nameSubstitute} className="flex flex-col gap-3">
                <input type="hidden" name="gameId" value={gameId} />
                {playerId && <input type="hidden" name="playerId" value={playerId} />}
                {replaceable.length === 1 ? (
                  <input type="hidden" name="replacedPlayerId" value={replaceable[0].playerId} />
                ) : (
                  <fieldset className="flex flex-col gap-1">
                    <legend className="mb-1 font-medium">Who can&apos;t play?</legend>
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
                        {player.playerId === playerId ? `${player.name} (you)` : player.name}
                      </label>
                    ))}
                  </fieldset>
                )}
                <Field
                  id={`sub-for-${gameId}`}
                  label={forYou ? "Who's playing for you?" : "Who's playing instead?"}
                  hint="Anyone from the club who isn't in this game already."
                >
                  {(control) => (
                    <Combobox
                      {...control}
                      name="substituteId"
                      listLabel="Club members"
                      placeholder="Type a name…"
                      options={(candidates ?? []).map((candidate) => ({ value: candidate.playerId, label: candidate.name }))}
                    />
                  )}
                </Field>
                <SubmitButton fullWidth pendingLabel="Saving…">
                  Save the sub
                </SubmitButton>
                <p className="text-xs text-fg-muted">
                  They play this game only: they arrange it and enter its score. Every other game stays the same.
                </p>
              </form>
            </Sheet>
          </>
        )}
      </div>
    </Card>
  );
}
