using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Coaching.Contracts;

/// <summary>NoReply is empty for a week that's off, which takes none.</summary>
public record CoachingWeekOtherReplies(DateOnly Date, IReadOnlyList<NamedPlayer> Outs, IReadOnlyList<NamedPlayer> NoReply);
