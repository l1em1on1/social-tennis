import { Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { createPlayer, updatePlayer } from "@/lib/actions";
import type { NameFormPage } from "@/lib/join";
import type { PlayerGender } from "@/lib/viewer";

/** Matches the API's limit (Player.NameMaxLength). */
const NAME_MAX_LENGTH = 100;

interface PlayerFormProps {
  /** Unique on the page: there is one form per Player on Profiles. */
  id: string;
  label: string;
  hint?: string;
  submitLabel: string;
  /** The page the form is on, where a refused value is reported. */
  from: NameFormPage;
  /**
   * Also ask for Gender, and show an edited Player's Level. The first sign-in
   * doesn't: one question, and the rest can wait for Profiles.
   */
  details?: boolean;
  /** Edits this Player; without it the form adds a new one. */
  player?: { id: string; name: string; gender: PlayerGender | null; level: number | null };
}

/**
 * A Player's own fields: adds one, or edits the one given. Level and Rating
 * aren't the holder's: a Club manager gives them on Manage (#15), so an edited
 * Player's Level is shown, and its Rating isn't.
 */
export function PlayerForm({ id, label, hint, submitLabel, from, details = false, player }: PlayerFormProps) {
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
      {details && (
        <>
          <Field id={`${id}-gender`} label="Plays as" hint="For men's, women's and mixed leagues.">
            {(control) => (
              <Select {...control} name="gender" defaultValue={player?.gender ?? ""}>
                <option value="">Not set</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </Select>
            )}
          </Field>
          {player && (
            <dl className="flex flex-col gap-1">
              <dt className="text-sm font-medium">Level</dt>
              <dd>{player.level === null ? "Not set yet" : player.level}</dd>
              <dd className="text-sm text-fg-muted">Your club sets it, from 1 to 5, and 5 is the strongest.</dd>
            </dl>
          )}
        </>
      )}
      <SubmitButton fullWidth pendingLabel="Saving…">
        {submitLabel}
      </SubmitButton>
    </form>
  );
}
