using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Coaching.Contracts;

public record YourCoachingReply(Guid PlayerId, SocialAnswer Answer);
