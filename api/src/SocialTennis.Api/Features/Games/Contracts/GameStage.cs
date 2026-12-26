namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>
/// EndDate is the deadline: the end of that day, in the Club's time zone (ADR-0016). Once Closed, a Manager can still
/// override a Score.
/// </summary>
public record GameStage(int Number, DateOnly StartDate, DateOnly EndDate, bool Closed);
