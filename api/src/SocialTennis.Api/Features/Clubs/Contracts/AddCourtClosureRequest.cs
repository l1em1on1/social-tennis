using FluentValidation;

namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>A time a court is closed, as whole days in the Club's time zone. It can start in the past or ahead.</summary>
/// <param name="LastDay">On or after its first day; none until further notice.</param>
public record AddCourtClosureRequest(DateOnly FirstDay, DateOnly? LastDay) : ICourtClosureDays
{
    public sealed class Validator : AbstractValidator<AddCourtClosureRequest>
    {
        public Validator() => CourtClosureRules.Days(this);
    }
}
