using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>Only once all 3 Games have a Score. Mark is the last answer.</summary>
public record LadderPlayersTie(TieMarkPlace Place, IReadOnlyList<Guid> TeamIds, LadderTieMark? Mark);
