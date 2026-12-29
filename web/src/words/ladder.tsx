export const ladderWords = {
  back: "Back to Leagues",
  manage: "Manage this league",
  setup: "How it's played",
  waiting: "Not started yet",
  waitHint: "The manager's still adding players. The ladder shows up once they start the league.",
  ended: "That's a wrap: the league's over, and this is how its last Stage finished.",
  held: "Stage held up",
  decide: "The manager sorts these out, then closes the Stage. Nobody moves until then.",
  settled: "Everything is settled: the manager closes it next.",
  title: "Ladder",
  you: "You",
  confirm: "The other side confirms each score",
  playBy: ({ foursomes, end }: { foursomes: boolean; end: string }) =>
    ` ${foursomes ? "Each Division plays 3 games, everyone partnering each of the others once, by" : "Everyone in a Division plays everyone else in it once, by"} ${end}.`,
  missing: ({ name, ended }: { name: string; ended: boolean }) =>
    `${name} ${ended ? "wasn't on the ladder for the last Stage" : "isn't on the ladder this Stage"}. If that's a mistake, ask the manager.`,
  notJoined: (name: string) => `${name} isn't in this league.`,
  seeLeagues: (name: string) => `See ${name}'s leagues`,
  finished: ({ place, division }: { place: string; division: number }) => (
    <>
      You finished <strong>{place}</strong> in Division {division}.
    </>
  ),
  was: (division: number) => (
    <>
      You were in <strong>Division {division}</strong>.
    </>
  ),
  play: ({ division, foursomes, opponents, end }: { division: number; foursomes: boolean; opponents: string; end: string }) => (
    <>
      You&apos;re in <strong>Division {division}</strong>.{" "}
      {foursomes ? (
        <>
          You play 3 games with and against <strong>{opponents}</strong> by {end}: arrange each game between the four of you.
        </>
      ) : (
        <>
          You play <strong>{opponents}</strong> by {end}: arrange each game between you.
        </>
      )}
    </>
  ),
  closed: ({ stage, date, waiting }: { stage: number; date: string; waiting: boolean }) =>
    `Stage ${stage} ended on ${date}${waiting ? " and is held up" : " and is waiting to close"}`,
  unscored: (game: string) => `No score yet: ${game}`,
  queried: (game: string) => `Score not agreed: ${game}`,
  tie: ({ division, names }: { division: number; names: readonly string[] }) => `A tie in Division ${division}: ${names.join(", ")}`,
  partner: (name: string) => `A new partner for ${name}`,
};
