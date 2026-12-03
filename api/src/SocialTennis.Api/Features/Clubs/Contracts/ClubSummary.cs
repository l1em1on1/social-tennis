namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>
/// One Club as it appears in a list. Deliberately separate from the
/// <see cref="SocialTennis.Api.Domain.Club"/> entity, so that adding a column —
/// an internal or audit field, say — is not automatically a public API change.
/// </summary>
/// <remarks>
/// A summary, not a detail view: when a single-Club endpoint arrives it gets its
/// own independent record rather than reusing this one (ADR-0012). Enriching the
/// detail view must never silently widen every row of a list.
/// </remarks>
/// <param name="CanManage">The caller runs this Club: its members, its Leagues and who manages those.</param>
/// <param name="CanCreateLeagues">The caller may create Leagues in it.</param>
/// <param name="CanCreateSocials">The caller may create Socials in it (#15): its managers and its Social managers.</param>
/// <param name="Today">The day it is where the Club is (ADR-0016), by the API's clock: where a new League's start date begins.</param>
public record ClubSummary(Guid Id, string Name, bool CanManage, bool CanCreateLeagues, bool CanCreateSocials, DateOnly Today);
