using FluentValidation;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>For that week alone. What's the same as the Social's follows the Social again.</summary>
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
            RuleFor(request => request.Note).AtMostLines(SocialSession.NoteMaxLength, "note");
        }
    }
}
