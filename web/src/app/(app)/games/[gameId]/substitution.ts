import type { NamedSub, SubPlayer } from "@/components/substitutes-card";
import type { components } from "@/lib/api/schema";

type Game = components["schemas"]["GetGameResponse"];

interface Regular extends SubPlayer {
  side: number;
  withdrawn: boolean;
}

interface Substitution {
  /** The Player who names or takes out a sub; null when a manager does, undefined when the reader may not. */
  actor: string | null | undefined;
  replaceable: SubPlayer[];
  named: NamedSub[];
}

/** Whoever isn't standing in, and whoever a sub plays for. */
function regularsOf(game: Game): Regular[] {
  return game.sides.flatMap((side) => [
    ...side.players
      .filter((player) => !player.subForPlayerId)
      .map((player) => ({ playerId: player.playerId, name: player.name, side: side.side, withdrawn: player.withdrawn })),
    ...game.substitutes
      .filter((sub) => sub.side === side.side)
      .map((sub) => ({
        playerId: sub.replacedPlayerId,
        name: sub.replaced,
        side: sub.side,
        withdrawn: side.players.some((player) => player.playerId === sub.substituteId && player.withdrawn),
      })),
  ]);
}

/** A manager acts for either Side, as no Player; a regular for their own Side, as the Acting Player. */
export function substitutionFor(game: Game, actingPlayerId: string | undefined): Substitution {
  const manager = game.canManage;
  const regulars = regularsOf(game);
  const onTeam = actingPlayerId !== undefined && game.yourRegularPlayerIds.includes(actingPlayerId);
  const yourSide = onTeam ? regulars.find((regular) => regular.playerId === actingPlayerId)?.side : undefined;
  const actor = manager ? null : yourSide === undefined ? undefined : actingPlayerId;
  const actsFor = (side: number): boolean => manager || side === yourSide;
  const open = !game.score && !game.notPlayed && !game.stage.closed;
  return {
    actor,
    replaceable:
      actor === undefined || !game.canNameSubstitutes
        ? []
        : regulars.filter((regular) => !regular.withdrawn && actsFor(regular.side)).map(({ playerId, name }) => ({ playerId, name })),
    named: game.substitutes.map((sub) => ({
      replacedPlayerId: sub.replacedPlayerId,
      replaced: sub.replaced,
      substitute: sub.substitute,
      // With subs turned off, one already named can still be taken out, as the API allows.
      canRemove: open && actor !== undefined && actsFor(sub.side),
    })),
  };
}
