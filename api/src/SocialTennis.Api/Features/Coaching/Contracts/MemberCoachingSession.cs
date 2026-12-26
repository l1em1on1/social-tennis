using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Coaching.Contracts;

/// <summary>Weeks are soonest first. Places is null for no limit.</summary>
public record MemberCoachingSession(
    Guid Id,
    string Name,
    CoachingAudience Audience,
    Weekday Weekday,
    TimeOnly StartTime,
    TimeOnly EndTime,
    int? Places,
    string? Note,
    IReadOnlyList<MemberCoachingWeek> Weeks);
