namespace SocialTennis.Api.Domain;

/// <summary>
/// A Set won on a tiebreak is 6–5 (or 9–8), with both Sides' tiebreak points; no other Set has them. A Match Tiebreak
/// holds its points as its games, and counts as one game wherever games are summed. A Retirement's last Set may be
/// unfinished.
/// </summary>
public sealed record ScoreSet(int First, int Second, int? FirstTiebreak, int? SecondTiebreak);
