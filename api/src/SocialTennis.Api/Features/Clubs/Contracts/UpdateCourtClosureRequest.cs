using FluentValidation;

namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>In the Club's time zone. LastDay is null until further notice.</summary>
public record UpdateCourtClosureRequest(DateOnly FirstDay, DateOnly? LastDay) : ICourtClosureDays
{
    public sealed class Validator : AbstractValidator<UpdateCourtClosureRequest>
    {
        public Validator() => CourtClosureRules.Days(this);
    }
}
