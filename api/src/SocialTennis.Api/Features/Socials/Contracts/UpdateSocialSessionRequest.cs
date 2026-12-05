using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// One week's settings, as its manager sets them for that week alone (#15), until it starts. What's the same as the
/// Social's follows the Social again: a later change to the Social reaches it.
/// </summary>
/// <param name="Note">The manager's note for that week, on more than one line if need be; none to clear it.</param>
/// <param name="CourtIds">
/// Its courts for that week (#352), the top court first: at least one, at most 30, each once, from the Club's enabled
/// courts. One disabled that the week or the Social picks already may stay. The Social's, in its order, follow the
/// Social's again.
/// </param>
public record UpdateSocialSessionRequest(
    TimeOnly StartTime,
    TimeOnly EndTime,
    IReadOnlyList<Guid> CourtIds,
    SocialFormat Format,
    RiverStart? RiverStart,
    SocialSingles Singles,
    string? Note = null) : IWeekSettings
{
    public sealed class Validator : AbstractValidator<UpdateSocialSessionRequest>
    {
        public Validator()
        {
            SocialRules.WeekSettings(this);
            RuleFor(request => request.Note).Note();
        }
    }
}
