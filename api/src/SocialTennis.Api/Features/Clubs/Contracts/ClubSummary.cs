namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>
/// Apart from the <see cref="SocialTennis.Api.Domain.Club"/> entity, so adding a column isn't a public API change, and
/// from <see cref="GetClubResponse"/>, so enriching that never widens every row of a list (ADR-0010). Today is where
/// the Club is (ADR-0016).
/// </summary>
public record ClubSummary(
    Guid Id, string Name, bool CanManage, bool CanCreateLeagues, bool CanCreateSocials, bool CanManageCoaching, DateOnly Today);
