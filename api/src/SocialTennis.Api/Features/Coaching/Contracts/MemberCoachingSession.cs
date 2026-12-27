using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Coaching.Contracts;

/// <summary>Weeks are soonest first. Places is null for no limit. YourPlayerIds are the caller's whose Level it's for.</summary>
public record MemberCoachingSession(
    Guid Id,
    string Name,
    CoachingAudience Audience,
    Weekday Weekday,
    TimeOnly StartTime,
    TimeOnly EndTime,
    int? Places,
    string? Note,
    int? MinLevel,
    int? MaxLevel,
    bool TakesReplies,
    IReadOnlyList<Guid> YourPlayerIds,
    IReadOnlyList<MemberCoachingWeek> Weeks);
