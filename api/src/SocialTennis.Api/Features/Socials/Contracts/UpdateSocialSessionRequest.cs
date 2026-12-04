using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// One week's settings, as its manager sets them for that week alone (#15), until it starts. What's the same as the
/// Social's follows the Social again: a later change to the Social reaches it.
/// </summary>
/// <param name="Note">The manager's note for that week, on more than one line if need be; none to clear it.</param>
/// <param name="CourtNames">
/// The names of its courts for that week, court 1's first, each up to 50 characters: a blank one for a court with no
/// name. The same as the Social's, for the courts the week has, it follows the Social's again. Left out, the week's
/// courts have no names.
/// </param>
public record UpdateSocialSessionRequest(
    TimeOnly StartTime,
    TimeOnly EndTime,
    int Courts,
    SocialFormat Format,
    RiverStart? RiverStart,
    SocialSingles Singles,
    string? Note = null,
    IReadOnlyList<string?>? CourtNames = null) : IWeekSettings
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
