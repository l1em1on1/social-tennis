using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>Apart from <see cref="GameScored"/>, which the others in the Game get, so it has its own route.</summary>
public sealed record ScoreToConfirm(Guid GameId, uint Version, Guid? ById, bool Changed, DateTimeOffset AnswerBy) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Games;
}
