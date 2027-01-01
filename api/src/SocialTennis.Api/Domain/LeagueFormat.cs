namespace SocialTennis.Api.Domain;

/// <summary>Everything that differs from one League Type to another.</summary>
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
    /// 1 in Foursomes too, where the Team of one is how the ladder, Games and Standings hold each Player.
    /// </summary>
    public abstract int PlayersPerTeam { get; }

    public bool HasPartners => PlayersPerTeam == 2;

    /// <summary>Of its games: Foursomes plays doubles with changing partners.</summary>
    public abstract GameKind Kind { get; }

    /// <summary>
    /// Every Division is always this size, so nobody joins, leaves or moves between them during a Stage, or at its close
    /// without a replacement. Null where Divisions vary.
    /// </summary>
    public abstract int? FixedDivisionSize { get; }

    public abstract bool CanBeKnockout { get; }

    public abstract bool HasStandingsMode { get; }

    /// <summary>Before it's the Manager's to settle.</summary>
    public abstract bool PlayersSettleTies { get; }

    /// <summary>
    /// Top first, and none if they're too few for one. Size is about how many a Division holds, where that isn't fixed.
    /// </summary>
    public abstract IReadOnlyList<int> ProposeDivisions(int competitors, int size);

    /// <summary>Each Side as indexes into the Division from its top.</summary>
    public abstract IEnumerable<(int[] First, int[] Second)> GamesIn(int divisionSize);

    /// <summary>Teams come in ladder order. A withdrawn Team's Games not played cost its opponents nothing.</summary>
    public abstract IReadOnlyList<Standing> Rank(
        IReadOnlyList<Guid> teams, IReadOnlyList<DivisionGame> games, StandingsMode mode, IReadOnlySet<Guid> withdrawn);

    private sealed class TeamsFormat(int playersPerTeam) : LeagueFormat
    {
        public override int PlayersPerTeam => playersPerTeam;

        public override GameKind Kind => playersPerTeam == 1 ? GameKind.Singles : GameKind.Doubles;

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

    private sealed class FoursomesFormat : LeagueFormat
    {
        public override int PlayersPerTeam => 1;

        public override GameKind Kind => GameKind.Doubles;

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
