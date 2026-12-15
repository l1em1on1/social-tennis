namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>A member of the Social's Club, for its managers to invite or take off its invitations.</summary>
/// <param name="Email">Only for a manager of the Club, since two members can share a name; null for a Social manager (ADR-0024).</param>
/// <param name="Invited">They're on its invitations.</param>
public record SocialInvitee(Guid PlayerId, string Name, string? Email, bool Invited);
