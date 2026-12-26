using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>Closures that aren't over, the soonest first. None for a member, who isn't shown them.</summary>
public record ClubCourt(Guid Id, int Number, CourtSurface Surface, bool Lights, IReadOnlyList<ClubCourtClosure> Closures);
