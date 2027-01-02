namespace SocialTennis.Api.Domain;

/// <summary>Running out of time isn't one: the date says so (<see cref="Challenge.StateOn"/>).</summary>
public enum ChallengeEnding
{
    Declined,
    Cancelled,
}
