"use client";

import { socialDrawWords } from "@/words/social-draw";
import { socialListWords } from "@/words/social-list";
import { addGameWords as words } from "@/words/social-scores";
import { useState, type ReactNode } from "react";
import { Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { addSocialGame } from "@/lib/actions/social-scores";
import { courtLabel, type SocialCourt, type SocialDraw } from "@/lib/social";

/**
 * For scores put in after the night, when the next round isn't there yet
 * because a score before it is missing, or isn't what was played. The players
 * are the draw's places, each by who held it in the round picked: a round with
 * a score keeps who played it, and any other has the draw's holders now. The
 * API asks that a member's own Player is in it, and that a game it replaces has
 * no score.
 */
export function SocialAddGame({
  socialId,
  date,
  manage,
  draw,
  courts: weekCourts,
  yours,
}: {
  socialId: string;
  date: string;
  /** On its managers' page, where they add any game. */
  manage: boolean;
  draw: Pick<SocialDraw, "roundCount" | "doublesCourts" | "singlesCourts" | "places" | "rounds" | "placesVersion">;
  /** The top court first: the draw's court 1 is the first it plays on. */
  courts: readonly SocialCourt[];
  /** The member's own Players, by id: the first in the draw starts on the first side. */
  yours: ReadonlySet<string>;
}): ReactNode {
  const doubles = draw.doublesCourts;
  const courts = doubles + draw.singlesCourts;
  const riverCourts = doubles > 0 ? doubles : courts;
  const rounds = draw.roundCount;
  const [round, setRound] = useState(Math.min(draw.rounds.length + 1, rounds));
  const [court, setCourt] = useState(1);
  const pairs = doubles > 0 && court <= riverCourts;
  // Who held each place in the round picked: its own, once it has a score; the draw's now, otherwise. Its version goes
  // with the game, so a round whose holders change before it's sent is refused, not saved under someone else's name.
  const picked = draw.rounds.find((each) => each.round === round);
  const held = picked?.scored ? picked.places : draw.places;
  const version = picked?.placesVersion ?? draw.placesVersion;
  const names = [...held.filter((place) => !place.empty)].sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "", "en-GB"));
  const own = names.find((place) => place.playerId && yours.has(place.playerId));
  const id = (part: string): string => `add-game-${date}-${part}`;

  const pick = (side: 1 | 2, seat: 1 | 2, label: string, start = ""): ReactNode => (
    <Field id={id(`side${side}-${seat}`)} label={label}>
      {(control) => (
        <Select {...control} name={`side${side}`} required defaultValue={start}>
          <option value="" disabled>
            {words.pick}
          </option>
          {names.map((place) => (
            <option key={place.place} value={place.place}>
              {place.guest ? socialListWords.guestNamed(place.name ?? "") : place.name}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );

  return (
    <Sheet title={words.title} trigger={manage ? words.title : words.triggerMember} triggerClassName="w-full">
      <form action={addSocialGame} className="flex flex-col gap-4">
        <input type="hidden" name="socialId" value={socialId} />
        <input type="hidden" name="date" value={date} />
        <input type="hidden" name="from" value={manage ? "manage" : "member"} />
        <input type="hidden" name="riverCourts" value={riverCourts} />
        <input type="hidden" name="placesVersion" value={version} />
        <p className="text-fg-muted">{words.what}</p>
        <div className="grid grid-cols-2 gap-3">
          <Field id={id("round")} label={words.round}>
            {(control) => (
              <Select {...control} name="round" value={round} onChange={(event) => setRound(Number(event.target.value))}>
                {Array.from({ length: rounds }, (_, index) => (
                  <option key={index} value={index + 1}>
                    {socialDrawWords.round(index + 1)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field id={id("court")} label={words.court}>
            {(control) => (
              <Select {...control} name="court" value={court} onChange={(event) => setCourt(Number(event.target.value))}>
                {Array.from({ length: courts }, (_, index) => (
                  <option key={index} value={index + 1}>
                    {courtLabel({ courtNumber: weekCourts[index]?.number ?? null })}
                    {index + 1 > riverCourts || doubles === 0 ? words.singles : ""}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        {/* Keyed by the round, by doubles or singles, and by who holds the places, so another round's names, a court of
            the other kind, or a place that changed hands while it's open start the boxes afresh. */}
        <fieldset key={`one-${round}-${String(pairs)}-${version}`} className="flex flex-col gap-3">
          <legend className="mb-2 font-semibold">{words.one}</legend>
          {pick(1, 1, pairs ? words.first : words.player, manage || !own ? "" : String(own.place))}
          {pairs && pick(1, 2, words.partner)}
          <Field id={id("side1Games")} label={words.games}>
            {(control) => <Input {...control} name="side1Games" type="number" inputMode="numeric" min={0} max={99} required />}
          </Field>
        </fieldset>
        <fieldset key={`other-${round}-${String(pairs)}-${version}`} className="flex flex-col gap-3">
          <legend className="mb-2 font-semibold">{words.other}</legend>
          {pick(2, 1, pairs ? words.first : words.player)}
          {pairs && pick(2, 2, words.partner)}
          <Field id={id("side2Games")} label={words.games}>
            {(control) => <Input {...control} name="side2Games" type="number" inputMode="numeric" min={0} max={99} required />}
          </Field>
        </fieldset>
        <SubmitButton fullWidth pendingLabel={words.adding}>
          {words.submit}
        </SubmitButton>
      </form>
    </Sheet>
  );
}
