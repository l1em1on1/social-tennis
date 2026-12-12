namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>The next Stage's dates as proposed: from the day after this one ends, for one Stage length.</summary>
public record CloseNextStage(DateOnly StartDate, DateOnly EndDate);
