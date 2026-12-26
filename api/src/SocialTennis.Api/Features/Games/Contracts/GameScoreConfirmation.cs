using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>
/// AskedSide answers it: anyone who played on that side confirms or queries it, and the other side may accept what a
/// query proposes. Turns has each of the User's Players with something to do about it. AnsweredBy is who confirmed, queried or accepted, and
/// null once a Manager settled it. An answer sends Version back (ADR-0018).
/// </summary>
public record GameScoreConfirmation(
    ScoreConfirmationStatus Status,
    int AskedSide,
    DateTimeOffset AnswerBy,
    string? AnsweredBy,
    ScoreSnapshot? Proposed,
    string? Note,
    IReadOnlyList<PlayerScoreTurn> Turns,
    uint Version);
