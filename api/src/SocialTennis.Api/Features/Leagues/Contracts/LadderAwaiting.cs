namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>See CONTEXT.md, Resolution Queue. Its Players see it too.</summary>
public record LadderAwaiting(IReadOnlyList<Guid> UnscoredGameIds, IReadOnlyList<LadderTie> Ties, IReadOnlyList<Guid> PartnersLeaving, IReadOnlyList<Guid> QueriedGameIds)
{
    public static LadderAwaiting Nothing { get; } = new([], [], [], []);
}
