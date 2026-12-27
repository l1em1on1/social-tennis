"use client";

import type { ReactNode } from "react";
import { deleteLeague, deleteSocial } from "@/lib/actions/admin";
import { deletionWords } from "@/words/delete-competition";
import { Button } from "./ui/button";
import { ConfirmSheet } from "./ui/confirm-sheet";

interface Competition {
  id: string;
  name: string;
  clubId: string;
  clubName: string;
}

export function DeleteCompetition({ kind, competition }: { kind: "league" | "social"; competition: Competition }): ReactNode {
  const { id, name, clubId, clubName } = competition;
  return (
    <div>
      <ConfirmSheet
        title={deletionWords.title(name)}
        fields={{ clubId, [`${kind}Id`]: id }}
        action={kind === "league" ? deleteLeague : deleteSocial}
        confirm={deletionWords[kind].confirm}
        trigger={(open, pending) => (
          <Button variant="ghost" className="text-danger" aria-haspopup="dialog" disabled={pending} onClick={open}>
            {pending ? deletionWords.pending : deletionWords[kind].open}
          </Button>
        )}
      >
        {deletionWords.warning({ name, clubName, losses: deletionWords[kind].losses })}
      </ConfirmSheet>
    </div>
  );
}
