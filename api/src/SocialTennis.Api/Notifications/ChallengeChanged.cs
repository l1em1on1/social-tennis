using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

public sealed record ChallengeChanged(Guid ChallengeId, Guid ChangedById, DateOnly Date, TimeOnly? StartTime, string? Court) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Games;
}
