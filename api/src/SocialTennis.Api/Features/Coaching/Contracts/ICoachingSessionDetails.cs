using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Coaching.Contracts;

public interface ICoachingSessionDetails
{
    string Name { get; }

    CoachingAudience Audience { get; }

    Weekday Weekday { get; }

    TimeOnly StartTime { get; }

    TimeOnly EndTime { get; }

    int? Places { get; }

    string? Note { get; }
}
