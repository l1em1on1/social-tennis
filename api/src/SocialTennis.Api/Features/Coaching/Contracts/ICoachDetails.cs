namespace SocialTennis.Api.Features.Coaching.Contracts;

public interface ICoachDetails
{
    string Name { get; }

    string Email { get; }

    string? About { get; }
}
