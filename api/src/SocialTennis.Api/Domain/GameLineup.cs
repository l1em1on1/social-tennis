namespace SocialTennis.Api.Domain;

/// <summary>
/// Build it with GameLineups, never from Team.Members in a handler.
/// Who plays is what the Game recorded with its Score, once it has one; until then the regulars, each replaced by their
/// Substitute if one is named. The ladder, Standings and the games each Player banks stay with the Teams: a
/// Substitute's result counts to the Team they stood in for.
/// </summary>
public sealed class GameLineup(
    IReadOnlyList<GameLineup.Entry> regulars,
    IReadOnlyList<GameLineup.Substitution> substitutes,
    IReadOnlyList<GameLineup.Entry>? recorded = null)
{
    public sealed record Entry(
        int Side, Guid TeamId, Guid PlayerId, string Name, Guid? UserId, bool Withdrawn, Guid? SubForPlayerId = null, string? SubFor = null);

    public sealed record Substitution(Guid ReplacedPlayerId, Guid PlayerId, string Name, Guid? UserId);

    public IReadOnlyList<Entry> Regulars { get; } = regulars;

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

    public bool Recorded { get; } = recorded is { Count: > 0 };

    public IEnumerable<Entry> Substitutes => Plays.Where(e => e.SubForPlayerId is not null);

    public bool PlaysIn(Guid playerId) => Plays.Any(e => e.PlayerId == playerId);

    public bool IsRegular(Guid playerId) => Regulars.Any(e => e.PlayerId == playerId);

    public int? RegularSideOf(Guid playerId) => Regulars.FirstOrDefault(e => e.PlayerId == playerId)?.Side;

    public int? SideOf(Guid playerId) => Plays.FirstOrDefault(e => e.PlayerId == playerId)?.Side;

    public IEnumerable<Guid> OnSide(int side) => Plays.Where(e => e.Side == side).Select(e => e.PlayerId);

    /// <summary>
    /// In singles or doubles a withdrawn Team's regular has nobody. In Foursomes, where each Player withdraws on their
    /// own, their partner for the Game may still be named for.
    /// </summary>
    public bool CanNameOnSideOf(Guid regularPlayerId) =>
        RegularSideOf(regularPlayerId) is { } side && Regulars.Any(e => e.Side == side && !e.Withdrawn);

    /// <summary>By a Manager, who names for either Side.</summary>
    public bool AnyoneToNameFor => Regulars.Any(e => !e.Withdrawn);
}
