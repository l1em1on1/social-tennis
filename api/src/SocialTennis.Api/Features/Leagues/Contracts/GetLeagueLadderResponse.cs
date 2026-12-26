using SocialTennis.Api.Contracts;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>
/// YourPlayerIds are the signed-in User's own in this League, on the ladder or off it: the Acting Player may not be
/// one. Managers is empty when only its Club's managers run it. Setup is optional, as the web can be released a moment
/// before the API that sends it.
/// </summary>
public record GetLeagueLadderResponse(
    Guid Id,
    string Name,
    string ClubName,
    LeagueType Type,
    LeagueStageSummary? Stage,
    IReadOnlyList<LadderDivision> Divisions,
    bool HeldUp,
    LadderAwaiting Awaiting,
    bool Ended,
    IReadOnlyList<Guid> YourPlayerIds,
    IReadOnlyList<LeagueManagerName> Managers,
    bool CanManage,
    LeagueSetup? Setup = null);
