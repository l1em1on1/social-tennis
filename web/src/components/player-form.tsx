import type { ReactNode } from "react";
import { Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { createPlayer, updatePlayer } from "@/lib/actions/players";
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
  /** Edits this Player; without it the form adds a new one. */
  player?: {
    id: string;
    name: string;
    gender: PlayerGender | null;
    clubs: { id: string; name: string; level: number | null }[];
  };
}

/**
 * A Player's own fields, the same at the first sign-in and on Profiles: adds one, or edits the one given. Level isn't the holder's: a Club manager gives it on Manage,
 * each Club its own, so an edited Player's Levels are shown. Their Rating, worked out from results, isn't.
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
      <Field
        id={`${id}-gender`}
        label="Plays as"
        hint={
          player
            ? "For men's, women's and mixed leagues."
            : "For men's, women's and mixed leagues. It can wait: change it any time in Profiles."
        }
      >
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
          {player.clubs.length === 0 ? (
            <dd>Not set yet</dd>
          ) : (
            player.clubs.map((club) => (
              <dd key={club.id} className="break-words">
                {`${club.name}: ${club.level ?? "Not set yet"}`}
              </dd>
            ))
          )}
          <dd className="text-sm text-fg-muted">Each club sets its own, from 1 to 5.</dd>
        </dl>
      )}
      <SubmitButton fullWidth pendingLabel="Saving…">
        {submitLabel}
      </SubmitButton>
    </form>
  );
}
