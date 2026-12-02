using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>A member of the League's Club who isn't in the League, for whoever runs it to add (#220).</summary>
/// <param name="Email">Only for a manager of the Club: a League manager adds by name alone (ADR-0024). Null otherwise.</param>
/// <param name="Gender">For the mixed-doubles warning when a Manager picks a new partner (#21 part 4), as when pairing (#6).</param>
public record AddablePlayer(Guid PlayerId, string Name, string? Email, PlayerGender? Gender = null);
