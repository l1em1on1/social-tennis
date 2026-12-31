using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Coaching.Contracts;

/// <summary>NoReply has the followers who haven't said, none for a week called off.</summary>
public record CoachingWeekOtherReplies(DateOnly Date, IReadOnlyList<NamedPlayer> Outs, IReadOnlyList<NamedPlayer> NoReply);
