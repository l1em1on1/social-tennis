using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Coaching.Contracts;

public record CoachingWeekOtherReplies(DateOnly Date, IReadOnlyList<NamedPlayer> Outs);
