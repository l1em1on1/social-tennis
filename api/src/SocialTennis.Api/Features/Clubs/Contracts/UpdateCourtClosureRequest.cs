using FluentValidation;

namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>A closure's days as a Manager changes them: whole days in the Club's time zone.</summary>
/// <param name="LastDay">On or after its first day; none until further notice.</param>
public record UpdateCourtClosureRequest(DateOnly FirstDay, DateOnly? LastDay) : ICourtClosureDays
{
    public sealed class Validator : AbstractValidator<UpdateCourtClosureRequest>
    {
        public Validator() => CourtClosureRules.Days(this);
    }
}
