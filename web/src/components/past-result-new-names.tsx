"use client";

import { useState, type ReactNode } from "react";
import { PlayerOptions } from "@/components/player-options";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import type { components } from "@/lib/api/schema";
import { LEVELS } from "@/lib/club";
import { nameMatchWords, uploadWords } from "@/words/past-upload";

type NamedPlayer = components["schemas"]["PastResultNamePlayer"];

export interface NewName {
  name: string;
  /** Whom the file before gave it to. */
  earlier?: string;
}

/** Its fields are numbered from `first`, after the shared names'. */
export function PastResultNewNames({ names, players, first }: { names: NewName[]; players: NamedPlayer[]; first: number }): ReactNode {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-semibold">{uploadWords.players}</legend>
      <p className="text-sm text-fg-muted">{uploadWords.playerHelp}</p>
      <ul aria-label={uploadWords.players} className="flex flex-col divide-y divide-border">
        {names.map((newName, i) => (
          <NewNameRow key={newName.name} {...newName} players={players} index={first + i} />
        ))}
      </ul>
    </fieldset>
  );
}

function NewNameRow({ name, earlier = "", players, index }: NewName & { players: NamedPlayer[]; index: number }): ReactNode {
  const [pick, setPick] = useState(earlier);
  const [level, setLevel] = useState("");
  return (
    <li className="flex flex-col gap-3 py-3 md:flex-row">
      <input type="hidden" name={`name-${index}`} value={name} />
      <div className="min-w-0 md:flex-1">
        <Field id={`new-pick-${index}`} label={nameMatchWords.who(name)}>
          {(control) => (
            <Select {...control} name={`pick-${index}`} value={pick} onChange={(event) => setPick(event.target.value)}>
              <option value="">{nameMatchWords.someoneNew}</option>
              <PlayerOptions name={name} players={players} />
            </Select>
          )}
        </Field>
      </div>
      {pick === "" && (
        <div className="min-w-0 md:flex-1">
          <Field id={`new-level-${index}`} label={nameMatchWords.levelOf(name)}>
            {(control) => (
              <Select {...control} name={`level-${index}`} value={level} onChange={(event) => setLevel(event.target.value)}>
                <option value="">{uploadWords.levelEmpty}</option>
                {LEVELS.map((offered) => (
                  <option key={offered} value={offered}>
                    {uploadWords.level(offered)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
      )}
    </li>
  );
}
