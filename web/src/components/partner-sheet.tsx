import type { ReactNode } from "react";
import { PartnerSwapForm, type AtClose, type SwapCandidate, type SwapPlayer } from "@/components/partner-swap-form";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { takeBackPartnerLeaving } from "@/lib/actions/leagues";

export interface PartnerTeam {
  teamId: string;
  players: SwapPlayer[];
  leavingPlayerId: string | null;
}

/**
 * Opens from the Team on the League's Manager page, from a Player's request to
 * leave, and from what waits on the close.
 */
export function PartnerSheet({
  leagueId,
  team,
  candidates,
  mixed,
  atClose,
  leaving,
  trigger,
  returnTo,
}: {
  leagueId: string;
  team: PartnerTeam;
  candidates: SwapCandidate[];
  mixed: boolean;
  /** For a Team nobody is leaving yet. */
  atClose: Exclude<AtClose, null>;
  /** When it's their request the sheet opens from. */
  leaving?: string;
  /** "icon" on the Team's row; otherwise the button's words. */
  trigger: "icon" | string;
  returnTo?: "close";
}): ReactNode {
  const teamName = team.players.map((player) => player.name).join(" & ");
  const leaver = team.players.find((player) => player.playerId === team.leavingPlayerId);
  const title = leaver ? `Who takes ${leaver.name}'s place?` : `Change ${teamName}'s partner?`;
  const form = (
    <PartnerSwapForm
      leagueId={leagueId}
      teamId={team.teamId}
      teamName={teamName}
      players={team.players}
      leaving={leaver?.playerId ?? leaving}
      candidates={candidates}
      mixed={mixed}
      atClose={leaver ? null : atClose}
      returnTo={returnTo}
    />
  );
  const content = (
    <>
      {leaver && (
        <p className="text-fg-muted">
          {leaver.name} leaves {teamName} at the close. Name the new partner, and they play the team&apos;s games still to play.
        </p>
      )}
      {form}
      {leaver && (
        <form action={takeBackPartnerLeaving} className="flex flex-col gap-2 border-t border-border pt-4">
          <input type="hidden" name="leagueId" value={leagueId} />
          <input type="hidden" name="teamId" value={team.teamId} />
          {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
          <p className="text-sm text-fg-muted">Staying after all? Nothing waits on the close for {teamName} then.</p>
          <SubmitButton variant="secondary" fullWidth pendingLabel="Taking back…">
            {`Take it back: ${leaver.name} stays`}
          </SubmitButton>
        </form>
      )}
    </>
  );

  return trigger === "icon" ? (
    <Sheet title={title} triggerIcon="swap" triggerWord="Partner" trigger={`Partner: change ${teamName}'s partner`}>
      {content}
    </Sheet>
  ) : (
    <Sheet title={title} trigger={trigger} triggerVariant="secondary">
      {content}
    </Sheet>
  );
}
