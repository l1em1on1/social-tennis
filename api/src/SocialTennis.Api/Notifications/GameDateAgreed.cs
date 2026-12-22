namespace SocialTennis.Api.Notifications;

/// <summary>
/// A Player set the Date a League Game's Players agreed, or moved it: raised by arranging the Game,
/// for its other Players. <see cref="GameDateAgreedComposer"/> writes it, with the Game's calendar file.
/// </summary>
/// <param name="GameId">The Game.</param>
/// <param name="SetById">The Player who set it.</param>
/// <param name="Date">The Date they agreed, in the Club's time zone.</param>
/// <param name="StartTime">When it starts that day, on the Club's clock; none for a Date without one.</param>
/// <param name="Court">The Court as the Players noted it, if they did.</param>
public sealed record GameDateAgreed(Guid GameId, Guid SetById, DateOnly Date, TimeOnly? StartTime, string? Court) : Notification
{
    /// <summary><see cref="NotificationMessage.About"/> for this Game's Date, whichever day it is.</summary>
    public static string AboutOf(Guid gameId) => $"game-date:{gameId}";
}
