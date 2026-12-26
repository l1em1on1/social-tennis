using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// Times are in the Club's time zone (ADR-0016). Courts has the top court first: the draw's court 1. RoundMinutes and
/// KeepScores are the ones the week started with, once it has. Draw is null until it's made.
/// </summary>
public record GetSocialSessionResponse(
    Guid SocialId,
    string SocialName,
    Guid ClubId,
    DateOnly Date,
    TimeOnly StartTime,
    TimeOnly EndTime,
    IReadOnlyList<SocialCourt> Courts,
    IReadOnlyList<SocialCourtClash> CourtClashes,
    SocialFormat Format,
    RiverStart? RiverStart,
    SocialSingles Singles,
    int RoundMinutes,
    bool KeepScores,
    string? Note,
    SocialSessionStatus Status,
    bool Changed,
    bool CanManage,
    bool CalledLately,
    SocialSessionList List,
    SocialSessionDraw? Draw,
    IReadOnlyList<SocialSessionPlayer> YourPlayers);
