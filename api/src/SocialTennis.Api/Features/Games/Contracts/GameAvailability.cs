namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>
/// The days that suit everyone in a Game (#9, #276), for its own Players
/// only: from today (or the Stage's start, if later) on, the days every one
/// of them picked, each at its own time or their default for its weekday,
/// with the time they all share. Those run to the Stage's end, or once a
/// Stage is held past its deadline, for the next week (owner, 2026-11-29).
/// </summary>
/// <param name="Shared">Earliest first; none if no day suits everyone yet. A day whose times don't overlap isn't one.</param>
/// <param name="NotGiven">The Players in it who haven't picked any day yet, by name: until they do, no day can suit everyone.</param>
public record GameAvailability(IReadOnlyList<SharedTime> Shared, IReadOnlyList<string> NotGiven);
