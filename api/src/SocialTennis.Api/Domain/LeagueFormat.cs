namespace SocialTennis.Api.Domain;

/// <summary>
/// How a League of one Type is played (CONTEXT.md, League Type): everything that differs from one Type to another.
/// </summary>
public abstract class LeagueFormat
{
    private static readonly LeagueFormat Singles = new TeamsFormat(playersPerTeam: 1);

    private static readonly LeagueFormat Doubles = new TeamsFormat(playersPerTeam: 2);

    private static readonly LeagueFormat Foursomes = new FoursomesFormat();

    public static LeagueFormat Of(LeagueType type) => type switch
    {
        LeagueType.SinglesMen or LeagueType.SinglesWomen or LeagueType.SinglesMixed => Singles,
        LeagueType.DoublesMen or LeagueType.DoublesWomen or LeagueType.DoublesMix => Doubles,
        LeagueType.Foursomes => Foursomes,
        _ => throw new ArgumentOutOfRangeException(nameof(type), type, "Unknown League Type."),
    };

    /// <summary>
    /// How many Players a <see cref="Team"/> holds. 1 in Foursomes too, whose Competitors are individual Players: the
    /// Team of one is how the ladder, Games and Standings hold each of them (ADR-0036).
    /// </summary>
    public abstract int PlayersPerTeam { get; }

    /// <summary>Whether two participants make a Team, as partners.</summary>
    public bool HasPartners => PlayersPerTeam == 2;

    /// <summary>
    /// The size every Division always is, so nobody joins, leaves or moves between them during a Stage, or at its close
    /// without a replacement. Null where Divisions vary.
    /// </summary>
    public abstract int? FixedDivisionSize { get; }

    public abstract bool CanBeKnockout { get; }

    /// <summary>Whether the Manager chooses how the Standings rank (<see cref="StandingsMode"/>).</summary>
    public abstract bool HasStandingsMode { get; }

    /// <summary>Whether the Players settle a tie for a place that moves, before it's the Manager's to settle.</summary>
    public abstract bool PlayersSettleTies { get; }

    /// <summary>
    /// The Division sizes to propose for <paramref name="competitors"/>, top first: none if they're too few for one.
    /// </summary>
    /// <param name="size">About how many the League's Divisions hold, where that isn't fixed.</param>
    public abstract IReadOnlyList<int> ProposeDivisions(int competitors, int size);

    /// <summary>A Division's Games, each Side as indexes into the Division from its top.</summary>
    public abstract IEnumerable<(int[] First, int[] Second)> GamesIn(int divisionSize);

    /// <summary>Ranks a Division's <paramref name="teams"/>, given in ladder order, by its <paramref name="games"/>.</summary>
    /// <param name="withdrawn">The Teams that have withdrawn, whose Games not played cost their opponents nothing.</param>
    public abstract IReadOnlyList<Standing> Rank(
        IReadOnlyList<Guid> teams, IReadOnlyList<DivisionGame> games, StandingsMode mode, IReadOnlySet<Guid> withdrawn);

    /// <summary>Singles and doubles: Teams play the others in their Division once each.</summary>
    private sealed class TeamsFormat(int playersPerTeam) : LeagueFormat
    {
        public override int PlayersPerTeam => playersPerTeam;

        public override int? FixedDivisionSize => null;

        public override bool CanBeKnockout => true;

        public override bool HasStandingsMode => true;

        public override bool PlayersSettleTies => false;

        public override IReadOnlyList<int> ProposeDivisions(int competitors, int size) =>
            competitors >= League.MinDivisionSize ? Ladder.ProposeDivisions(competitors, size) : [];

        public override IEnumerable<(int[] First, int[] Second)> GamesIn(int divisionSize) =>
            Ladder.RoundRobin(divisionSize).Select(pair => (new[] { pair.First }, new[] { pair.Second }));

        public override IReadOnlyList<Standing> Rank(
            IReadOnlyList<Guid> teams, IReadOnlyList<DivisionGame> games, StandingsMode mode, IReadOnlySet<Guid> withdrawn) =>
            Standings.Rank(
                teams,
                [.. games.Select(g => new StandingsGame(g.First[0], g.Second[0], g.Result, g.NotPlayed))],
                mode,
                withdrawn);
    }

    /// <summary>Foursomes: Divisions of 4 Players, who partner each of the others once (ADR-0036).</summary>
    private sealed class FoursomesFormat : LeagueFormat
    {
        public override int PlayersPerTeam => 1;

        public override int? FixedDivisionSize => League.FoursomesDivisionSize;

        public override bool CanBeKnockout => false;

        public override bool HasStandingsMode => false;

        public override bool PlayersSettleTies => true;

        public override IReadOnlyList<int> ProposeDivisions(int competitors, int size) => Ladder.ProposeFoursomes(competitors);

        public override IEnumerable<(int[] First, int[] Second)> GamesIn(int divisionSize) => Ladder.FoursomesRotation;

        public override IReadOnlyList<Standing> Rank(
            IReadOnlyList<Guid> teams, IReadOnlyList<DivisionGame> games, StandingsMode mode, IReadOnlySet<Guid> withdrawn) =>
            Standings.RankFoursomes(teams, games);
    }
}
