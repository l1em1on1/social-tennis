namespace SocialTennis.Api.Words;

/// <summary>
/// What a notification says, in the bell, by email and on a phone alike. LockScreen shows where anyone may read it: no
/// name, place, date or time. Link is its button's words, or none.
/// </summary>
public sealed record MessageWords(string Title, string LockScreen, IReadOnlyList<string> Lines, string? Link);
