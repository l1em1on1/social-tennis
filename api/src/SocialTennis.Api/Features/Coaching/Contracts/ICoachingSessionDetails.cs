using SocialTennis.Api.Domain;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Coaching.Contracts;

public interface ICoachingSessionDetails : ILevelRange
{
    string Name { get; }

    CoachingAudience Audience { get; }

    Weekday Weekday { get; }

    TimeOnly StartTime { get; }

    TimeOnly EndTime { get; }

    int? Places { get; }

    string? Note { get; }

    bool TakesReplies { get; }
}
