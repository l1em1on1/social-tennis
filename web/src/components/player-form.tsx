import type { ReactNode } from "react";
import { Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { createPlayer, updatePlayer } from "@/lib/actions/players";
import type { NameFormPage } from "@/lib/join";
import type { PlayerGender } from "@/lib/viewer";
import { playerFormWords } from "@/words/profiles";

const { gender, level } = playerFormWords;

/** Matches the API's limit (Player.NameMaxLength). */
const NAME_MAX_LENGTH = 100;

interface PlayerFormProps {
  /** Unique on the page: there is one form per Player on Profiles. */
  id: string;
  label: string;
  hint?: string;
  submitLabel: string;
  /** Where a refused value is reported. */
  from: NameFormPage;
  /** Without it the form adds a new one. */
  player?: {
    id: string;
    name: string;
    gender: PlayerGender | null;
    clubs: { id: string; name: string; level: number | null }[];
  };
}

/**
 * Level isn't the holder's: each Club gives its own on Manage, so an edited
 * Player's Levels are only shown. Their Rating, worked out from results, isn't.
 */
export function PlayerForm({ id, label, hint, submitLabel, from, player }: PlayerFormProps): ReactNode {
  return (
    <form action={player ? updatePlayer : createPlayer} className="flex flex-col gap-4">
      <input type="hidden" name="from" value={from} />
      {player && <input type="hidden" name="playerId" value={player.id} />}
      <Field id={id} label={label} hint={hint}>
        {(control) => (
          <Input
            {...control}
            name="name"
            required
            maxLength={NAME_MAX_LENGTH}
            autoComplete={player ? "off" : "name"}
            defaultValue={player?.name}
          />
        )}
      </Field>
      <Field id={`${id}-gender`} label={gender.label} hint={player ? gender.hint : gender.newPlayerHint}>
        {(control) => (
          <Select {...control} name="gender" defaultValue={player?.gender ?? ""}>
            <option value="">{gender.none}</option>
            <option value="Male">{gender.options.Male}</option>
            <option value="Female">{gender.options.Female}</option>
          </Select>
        )}
      </Field>
      {player && (
        <dl className="flex flex-col gap-1">
          <dt className="text-sm font-medium">{level.label}</dt>
          {player.clubs.length === 0 ? (
            <dd>{level.none}</dd>
          ) : (
            player.clubs.map((club) => (
              <dd key={club.id} className="break-words">
                {level.atClub({ club: club.name, level: club.level })}
              </dd>
            ))
          )}
          <dd className="text-sm text-fg-muted">{level.hint}</dd>
        </dl>
      )}
      <SubmitButton fullWidth pendingLabel={playerFormWords.pending}>
        {submitLabel}
      </SubmitButton>
    </form>
  );
}
