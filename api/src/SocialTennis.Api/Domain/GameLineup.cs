namespace SocialTennis.Api.Domain;

/// <summary>
/// Who is in a League Game, by one rule everywhere (#11): its Teams' regular Players, and who plays. Who plays
/// decides who enters or corrects its Score, who arranges it, whose Game it is ("your Players") and whose free days
/// make its shared ones. Build it with <c>GameLineups</c>, never from <c>Team.Members</c> in a handler.
/// </summary>
/// <remarks>
/// Who plays is what the Game recorded with its Score (<see cref="GamePlayed"/>), once it has one; until then the
/// regulars, each replaced by their Substitute if one is named. The ladder, Standings and the games each Player
/// banks stay with the Teams on its Sides: a Substitute's result counts to the Team, or in Foursomes the Player,
/// they stood in for.
/// </remarks>
/// <param name="regulars">The Teams' regular Players, Side by Side.</param>
/// <param name="substitutes">The Substitutes named for its regulars; one for a Player who isn't a regular stands in for nobody.</param>
/// <param name="recorded">Who played, as recorded with its Score; none before it has one.</param>
public sealed class GameLineup(
    IReadOnlyList<GameLineup.Entry> regulars,
    IReadOnlyList<GameLineup.Substitution> substitutes,
    IReadOnlyList<GameLineup.Entry>? recorded = null)
{
    /// <summary>A Player in the Game, on a Side, in the place of a Team on it.</summary>
    /// <param name="Side">1 or 2.</param>
    /// <param name="TeamId">The Team whose place they take on the Side (in Foursomes, a Team of one: ADR-0036).</param>
    /// <param name="UserId">The User who holds them, if any.</param>
    /// <param name="Withdrawn">The Team whose place they take has withdrawn from the League (#21).</param>
    /// <param name="SubForPlayerId">As a Substitute, the regular they stand in for; none for a regular.</param>
    /// <param name="SubFor">That regular's name.</param>
    public sealed record Entry(
        int Side, Guid TeamId, Guid PlayerId, string Name, Guid? UserId, bool Withdrawn, Guid? SubForPlayerId = null, string? SubFor = null);

    /// <summary>A Substitute named for a regular, not yet played.</summary>
    public sealed record Substitution(Guid ReplacedPlayerId, Guid PlayerId, string Name, Guid? UserId);

    /// <summary>The Teams' regular Players, Side by Side: who is on the Team, whether or not they play.</summary>
    public IReadOnlyList<Entry> Regulars { get; } = regulars;

    /// <summary>Who plays, Side by Side, a Substitute in the place of the regular they stand in for.</summary>
    public IReadOnlyList<Entry> Plays { get; } = recorded is { Count: > 0 }
        ? recorded
        :
        [
            .. regulars.Select(regular => substitutes.FirstOrDefault(s => s.ReplacedPlayerId == regular.PlayerId) is { } sub
                ? regular with
                {
                    PlayerId = sub.PlayerId,
                    Name = sub.Name,
                    UserId = sub.UserId,
                    SubForPlayerId = regular.PlayerId,
                    SubFor = regular.Name,
                }
                : regular),
        ];

    /// <summary>Whether who played is recorded: the Game has a Score.</summary>
    public bool Recorded { get; } = recorded is { Count: > 0 };

    /// <summary>Who stands in, and for whom.</summary>
    public IEnumerable<Entry> Substitutes => Plays.Where(e => e.SubForPlayerId is not null);

    /// <summary>Whether a Player plays in the Game.</summary>
    public bool PlaysIn(Guid playerId) => Plays.Any(e => e.PlayerId == playerId);

    /// <summary>Whether a Player is on one of the Game's Teams, whether or not they play it.</summary>
    public bool IsRegular(Guid playerId) => Regulars.Any(e => e.PlayerId == playerId);

    /// <summary>The Player's Side as a regular; none if they aren't one.</summary>
    public int? RegularSideOf(Guid playerId) => Regulars.FirstOrDefault(e => e.PlayerId == playerId)?.Side;

    /// <summary>
    /// Whether a regular has anyone on their Side to name a Substitute for: a regular whose Team hasn't withdrawn
    /// (#21). In singles or doubles a withdrawn Team's regular has nobody; in Foursomes, where each Player withdraws on
    /// their own (ADR-0036), their partner for the Game may still be named for.
    /// </summary>
    public bool CanNameOnSideOf(Guid regularPlayerId) =>
        RegularSideOf(regularPlayerId) is { } side && Regulars.Any(e => e.Side == side && !e.Withdrawn);

    /// <summary>Whether anyone in the Game can still be named for, by a Manager, who names for either Side.</summary>
    public bool AnyoneToNameFor => Regulars.Any(e => !e.Withdrawn);
}
