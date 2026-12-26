using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

/// <summary>
/// Nothing changes until the Manager accepts. A Team withdrawn directly has an accepted request nobody asked for. At
/// most one waits per Team.
/// </summary>
public class WithdrawalRequest
{
    public Guid Id { get; set; }

    public Guid LeagueId { get; set; }

    public Guid TeamId { get; set; }

    public Team Team { get; set; } = null!;

    /// <summary>Null when the Manager withdrew the Team directly.</summary>
    public Guid? PlayerId { get; set; }

    public Player? Player { get; set; }

    public DateTimeOffset RequestedAt { get; set; }

    public WithdrawalStatus Status { get; set; }

    public DateTimeOffset? DecidedAt { get; set; }

    /// <summary>Null once their account is deleted.</summary>
    public Guid? DecidedByUserId { get; set; }
}

/// <summary>A Player cancelling one that waits deletes it.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<WithdrawalStatus>))]
public enum WithdrawalStatus
{
    Pending = 1,
    Accepted = 2,
    Declined = 3,
    /// <summary>
    /// The Player leaves at the Stage's close, and the Manager names a new partner by then. The Team plays on with subs
    /// meanwhile. Set without a request, it names the Player who leaves.
    /// </summary>
    PartnerLeaving = 4,
    /// <summary>Nobody is shown it.</summary>
    PartnerSwapped = 5,
}
