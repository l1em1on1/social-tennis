using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// A manager let a Player who asked into a Club, or declined them: raised for the User who asked.
/// <see cref="ClubJoinAnsweredComposer"/> writes it.
/// </summary>
/// <param name="ClubId">The Club.</param>
/// <param name="PlayerId">The Player who asked.</param>
/// <param name="LetIn">They're a member now; otherwise their request is gone, and they may ask again.</param>
public sealed record ClubJoinAnswered(Guid ClubId, Guid PlayerId, bool LetIn) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Leagues;
}
