using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// Whoever runs a Social is calling for players for one of its weeks (<see cref="Features.Socials.CallForPlayers"/>): raised
/// for the Players it's for who aren't In or Out. <see cref="SocialPlayersWantedComposer"/> writes it.
/// </summary>
/// <param name="SocialId">The Social.</param>
/// <param name="Date">The week's date, in the Club's time zone.</param>
public sealed record SocialPlayersWanted(Guid SocialId, DateOnly Date) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Socials;

    public override Guid? MutedWithSocial => SocialId;
}
