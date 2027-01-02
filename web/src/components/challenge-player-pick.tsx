"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Combobox } from "@/components/ui/combobox";
import { Field } from "@/components/ui/field";
import type { components } from "@/lib/api/schema";
import { challengeWords } from "@/words/challenges";

type Candidate = components["schemas"]["ChallengeCandidate"];

const PAUSE_MS = 250;

/**
 * Asks for the members a typed name matches, so the page never holds the whole Club. `first` is what it offers before
 * anything is typed.
 */
export function ChallengePlayerPick({
  name,
  label,
  clubId,
  playerId,
  first,
  error,
}: {
  name: string;
  label: string;
  clubId: string;
  playerId: string;
  first: Candidate[];
  error?: string;
}): ReactNode {
  const words = challengeWords.form;
  const [candidates, setCandidates] = useState(first);
  const [search, setSearch] = useState<"done" | "looking" | "failed">("done");
  const asked = useRef<{ timer: number; request: AbortController }>(null);

  const drop = (): void => {
    window.clearTimeout(asked.current?.timer);
    asked.current?.request.abort();
  };
  useEffect(() => drop, []);

  function look(text: string): void {
    drop();
    const q = text.trim();
    if (q === "") {
      setCandidates(first);
      setSearch("done");
      return;
    }
    setSearch("looking");
    const request = new AbortController();
    const timer = window.setTimeout(() => {
      fetch(`/challenges/candidates?${new URLSearchParams({ club: clubId, player: playerId, q })}`, { signal: request.signal })
        .then((response) => (response.ok ? (response.json() as Promise<Candidate[]>) : Promise.reject(new Error(`${response.status}`))))
        .then((found) => {
          setCandidates(found);
          setSearch("done");
        })
        .catch(() => {
          if (request.signal.aborted) return;
          // The ones an earlier text found may leave out another member of the same name.
          setCandidates([]);
          setSearch("failed");
        });
    }, PAUSE_MS);
    asked.current = { timer, request };
  }

  return (
    <Field id={name} label={label} error={error}>
      {(control) => (
        <Combobox
          {...control}
          name={name}
          options={candidates.map((found) => ({
            value: found.playerId,
            label: found.name,
            detail: found.level ? words.level(found.level) : undefined,
          }))}
          onType={look}
          looking={search === "looking"}
          placeholder={words.placeholder}
          listLabel={words.members}
          noMatches={search === "looking" ? words.looking : search === "failed" ? words.lookFailed : undefined}
        />
      )}
    </Field>
  );
}
