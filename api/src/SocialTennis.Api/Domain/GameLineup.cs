namespace SocialTennis.Api.Domain;

/// <summary>
/// Who is in a League Game, by one rule everywhere (#11): its Teams' regular Players, and who plays. Who plays decides
/// who enters or corrects its Score, who arranges it, whose Game it is ("your Players") and whose free days make its
/// shared ones. Build it with <c>GameLineups</c>, never from <c>Team.Members</c> in a handler.
/// </summary>
public sealed class GameLineup(IReadOnlyList<GameLineup.Entry> regulars)
{
    /// <summary>A Player in the Game, on a Side, in the place of a Team on it.</summary>
    /// <param name="Side">1 or 2.</param>
    /// <param name="TeamId">The Team whose place they take on the Side (in Foursomes, a Team of one: ADR-0036).</param>
    /// <param name="UserId">The User who holds them, if any.</param>
    /// <param name="Withdrawn">Their Team has withdrawn from the League (#21).</param>
    public sealed record Entry(int Side, Guid TeamId, Guid PlayerId, string Name, Guid? UserId, bool Withdrawn);

    /// <summary>The Teams' regular Players, Side by Side.</summary>
    public IReadOnlyList<Entry> Regulars { get; } = regulars;

    /// <summary>Who plays, Side by Side.</summary>
    public IReadOnlyList<Entry> Plays { get; } = regulars;

    /// <summary>Whether a Player plays in the Game.</summary>
    public bool PlaysIn(Guid playerId) => Plays.Any(e => e.PlayerId == playerId);
}
