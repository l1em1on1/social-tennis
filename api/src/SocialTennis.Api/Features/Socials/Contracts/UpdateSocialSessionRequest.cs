using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// One week's settings, as its manager sets them for that week alone (#15), until it starts. What's the same as the
/// Social's follows the Social again: a later change to the Social reaches it.
/// </summary>
/// <param name="Note">The manager's note for that week, on more than one line if need be; none to clear it.</param>
public record UpdateSocialSessionRequest(
    TimeOnly StartTime,
    TimeOnly EndTime,
    int Courts,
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
