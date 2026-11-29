namespace SocialTennis.Api.Domain;

/// <summary>
/// A Player's default time on one weekday (#276; CONTEXT.md, Default times):
/// from <see cref="From"/> to <see cref="To"/>, or any time with neither. A
/// weekday with no row is any time. It only sets the time of a day the Player
/// picks (<see cref="AvailableDay"/>): it never makes a day free (owner,
/// 2026-11-29). The same in every League. It's the Player's alone: deleting
/// their account deletes it (<c>AccountDeletion</c>).
/// </summary>
public class DefaultTime
{
    public Guid PlayerId { get; set; }

    public Player Player { get; set; } = null!;

    public Weekday Weekday { get; set; }

    /// <summary>From when, with <see cref="To"/>; none with none is any time.</summary>
    public TimeOnly? From { get; set; }

    /// <summary>Until when, after <see cref="From"/>.</summary>
    public TimeOnly? To { get; set; }
}
