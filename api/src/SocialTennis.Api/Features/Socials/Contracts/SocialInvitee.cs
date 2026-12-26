namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>Email only for a manager of the Club, since two members can share a name (ADR-0024).</summary>
public record SocialInvitee(Guid PlayerId, string Name, string? Email, bool Invited);
