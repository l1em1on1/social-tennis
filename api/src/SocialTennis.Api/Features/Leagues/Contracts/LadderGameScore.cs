using SocialTennis.Api.Contracts;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>Confirmation is null when nobody was asked, or nobody answered in time. AskedSide is null when nobody was asked.</summary>
public record LadderGameScore(
    int Winner, bool Retired, IReadOnlyList<SetScore> Sets, ScoreConfirmationStatus? Confirmation = null, int? AskedSide = null);
