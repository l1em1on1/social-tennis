namespace SocialTennis.Api.Notifications;

/// <summary>
/// A Social's managers invited a Player to it: raised by inviting them, for the User holding them.
/// <see cref="SocialInvitedComposer"/> writes it.
/// </summary>
/// <param name="SocialId">The Social.</param>
/// <param name="PlayerId">The Player invited.</param>
public sealed record SocialInvited(Guid SocialId, Guid PlayerId) : Notification;
