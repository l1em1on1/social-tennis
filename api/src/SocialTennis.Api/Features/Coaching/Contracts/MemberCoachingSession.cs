using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Coaching.Contracts;

/// <summary>Weeks are soonest first. Places is null for no limit. YourPlayerIds are the caller's whose Level it's for,
/// and FollowingPlayerIds those of the caller's who follow it.</summary>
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
    IReadOnlyList<Guid> FollowingPlayerIds,
    IReadOnlyList<MemberCoachingWeek> Weeks);
