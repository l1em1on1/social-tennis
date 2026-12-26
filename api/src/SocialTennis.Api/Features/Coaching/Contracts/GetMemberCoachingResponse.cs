using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Coaching.Contracts;

public record GetMemberCoachingResponse(IReadOnlyList<MemberClubCoaching> Clubs, PageInfo Page);
