using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

public sealed record GameDateAgreed(Guid GameId, Guid SetById, DateOnly Date, TimeOnly? StartTime, string? Court) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Games;
}
