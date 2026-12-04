"use client";

import { useState } from "react";
import { Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { addSocialGame } from "@/lib/actions";
import { courtLabel, type SocialDraw } from "@/lib/social";

/**
 * In the river, a game added with its score by picking its players (#16, PR 7): for scores put in after the night,
 * when the next round isn't there yet because a score before it is missing, or isn't what was played. Its round and
 * court, two a side on a doubles court and one on a singles court, from the names in the draw, then the games each side
 * won. A member's own Player starts on the first side; the API asks that they're in it, and that a game it replaces has
 * no score. Behind a sheet, under the draw.
 */
export function SocialAddGame({
  socialId,
  date,
  manage,
  draw,
  courtNames,
  yours,
}: {
  socialId: string;
  date: string;
  /** From its managers' page: they add any game. */
  manage: boolean;
  draw: Pick<SocialDraw, "roundCount" | "doublesCourts" | "singlesCourts" | "places" | "rounds">;
  /** The week's names for its courts (#120), court 1's first. */
  courtNames: readonly string[];
  /** The member's own Players, by id: the first in the draw starts on the first side. */
  yours: ReadonlySet<string>;
}) {
  const doubles = Number(draw.doublesCourts);
  const courts = doubles + Number(draw.singlesCourts);
  const riverCourts = doubles > 0 ? doubles : courts;
  const [court, setCourt] = useState(1);
  const pairs = doubles > 0 && court <= riverCourts;
  const names = [...draw.places.filter((place) => !place.empty && place.entryId)].sort((a, b) =>
    (a.name ?? "").localeCompare(b.name ?? "", "en-GB"),
  );
  const own = names.find((place) => place.playerId && yours.has(place.playerId))?.entryId ?? "";
  const rounds = Number(draw.roundCount);
  const id = (part: string) => `add-game-${date}-${part}`;

  /** One player's box: a name from the draw. */
  const pick = (side: 1 | 2, seat: 1 | 2, label: string, start = "") => (
    <Field id={id(`side${side}-${seat}`)} label={label}>
      {(control) => (
        <Select {...control} name={`side${side}`} required defaultValue={start}>
          <option value="" disabled>
            Pick a player…
          </option>
          {names.map((place) => (
            <option key={place.entryId} value={place.entryId!}>
              {place.guest ? `${place.name} (guest)` : place.name}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );

  return (
    <Sheet title="Add a game" trigger={manage ? "Add a game" : "Add a game you played"} triggerClassName="w-full">
      <form action={addSocialGame} className="flex flex-col gap-4">
        <input type="hidden" name="socialId" value={socialId} />
        <input type="hidden" name="date" value={date} />
        <input type="hidden" name="from" value={manage ? "manage" : "member"} />
        <input type="hidden" name="riverCourts" value={riverCourts} />
        <p className="text-fg-muted">
          For a game that isn&apos;t in the draw as you played it. It takes the place of what we worked out for that round, unless that has
          a score.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <Field id={id("round")} label="Round">
            {(control) => (
              <Select {...control} name="round" defaultValue={String(Math.min(draw.rounds.length + 1, rounds))}>
                {Array.from({ length: rounds }, (_, index) => (
                  <option key={index} value={index + 1}>
                    Round {index + 1}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field id={id("court")} label="Court">
            {(control) => (
              <Select {...control} name="court" value={court} onChange={(event) => setCourt(Number(event.target.value))}>
                {Array.from({ length: courts }, (_, index) => (
                  <option key={index} value={index + 1}>
                    {courtLabel({ court: index + 1, courtName: courtNames[index] })}
                    {index + 1 > riverCourts || doubles === 0 ? " · singles" : ""}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        {/* Keyed by doubles or singles, so a court of the other kind starts its boxes afresh. */}
        <fieldset key={String(pairs)} className="flex flex-col gap-3">
          <legend className="mb-2 font-semibold">One side</legend>
          {pick(1, 1, pairs ? "First player" : "Player", manage ? "" : own)}
          {pairs && pick(1, 2, "Partner")}
          <Field id={id("side1Games")} label="Games won">
            {(control) => <Input {...control} name="side1Games" type="number" inputMode="numeric" min={0} max={99} required />}
          </Field>
        </fieldset>
        <fieldset key={`other-${String(pairs)}`} className="flex flex-col gap-3">
          <legend className="mb-2 font-semibold">The other side</legend>
          {pick(2, 1, pairs ? "First player" : "Player")}
          {pairs && pick(2, 2, "Partner")}
          <Field id={id("side2Games")} label="Games won">
            {(control) => <Input {...control} name="side2Games" type="number" inputMode="numeric" min={0} max={99} required />}
          </Field>
        </fieldset>
        <SubmitButton fullWidth pendingLabel="Adding the game…">
          Add the game
        </SubmitButton>
      </form>
    </Sheet>
  );
}
