using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Coaching.Contracts;

public record UpdateCoachingSessionRequest(
    string Name,
    CoachingAudience Audience,
    Weekday Weekday,
    TimeOnly StartTime,
    TimeOnly EndTime,
    int? Places = null,
    string? Note = null,
    int? MinLevel = null,
    int? MaxLevel = null,
    bool TakesReplies = true)
    : ICoachingSessionDetails
{
    public sealed class Validator : AbstractValidator<UpdateCoachingSessionRequest>
    {
        public Validator() => CoachingRules.Session(this);
    }
}
