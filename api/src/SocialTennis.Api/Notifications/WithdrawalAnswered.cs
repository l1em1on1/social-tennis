using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// A manager answered a Player's request to withdraw their Team from a League: raised for the Users holding the Team's
/// Players, since it's the Team that goes or stays. <see cref="WithdrawalAnsweredComposer"/> writes it.
/// </summary>
/// <param name="RequestId">The request, answered yes or no.</param>
public sealed record WithdrawalAnswered(Guid RequestId) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Leagues;
}
