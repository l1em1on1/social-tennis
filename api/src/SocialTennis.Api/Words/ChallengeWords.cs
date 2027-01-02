using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Words;

public static class ChallengeWords
{
    private const string Link = "See the challenge";

    private const string Off = "Your challenge is off";

    public static MessageWords Made(string by, ChallengeTold challenge) => new(
        $"{by} challenged you: {challenge.When}",
        "You've got a new challenge",
        [
            challenge.Match,
            challenge.WhenAndWhere,
            challenge.Kind switch
            {
                ChallengeKind.Counts => "It counts towards your ratings.",
                ChallengeKind.Private => "It's private: only its players see it.",
                _ => "It's a friendly.",
            },
            "Are you in? It's on once everyone says yes.",
            challenge.Club,
        ],
        Link);

    public static MessageWords On(ChallengeTold challenge) => new(
        $"Your challenge is on: {challenge.When}",
        "Your challenge is on",
        ["Everyone said yes.", challenge.Match, challenge.WhenAndWhere, challenge.Club],
        Link);

    public static MessageWords Changed(string by, ChallengeTold challenge, bool waiting) => new(
        $"Your challenge has changed: {challenge.When}",
        "Your challenge has changed",
        [
            $"{by} changed when or where you're playing.",
            challenge.Match,
            challenge.WhenAndWhere,
            .. waiting ? ["Not everyone has said yes yet."] : Array.Empty<string>(),
            challenge.Club,
        ],
        Link);

    public static MessageWords Declined(string by, ChallengeTold challenge) => Over($"{by} can't make it.", challenge);

    /// <summary>By is null when one of its Players left the Club.</summary>
    public static MessageWords Cancelled(string? by, ChallengeTold challenge) =>
        Over(by is null ? "Someone in it has left the club." : $"{by} cancelled it.", challenge);

    public static MessageWords ScoreToConfirm(string by, string result, DateTimeOffset answerBy, ChallengeTold challenge) => new(
        "Can you confirm your challenge's score?",
        "A challenge's score needs confirming",
        [
            $"{by} entered the score.",
            challenge.Match,
            result,
            $"Is it right? Confirm it, or put in what you have, by {Written.When(answerBy)}. After that it stands.",
            challenge.Club,
        ],
        Link);

    public static MessageWords ScoreQueried(string by, string result, ChallengeTold challenge) => new(
        "Your challenge's score has been queried",
        "A challenge's score was queried",
        [
            $"{by} has a different score.",
            challenge.Match,
            result,
            "If it's right, confirm it. If not, put in what you have. It counts once you both agree.",
            challenge.Club,
        ],
        Link);

    public static string Level(string games) => $"Level at {games}";

    private static MessageWords Over(string why, ChallengeTold challenge) =>
        new($"{Off}: {challenge.When}", Off, [why, challenge.Match, challenge.Club], Link);
}

/// <summary>Match is who plays whom ("Ann v Bob").</summary>
public sealed record ChallengeTold(string Match, string Club, DateOnly Date, TimeOnly? StartTime, string? Court, ChallengeKind Kind)
{
    public string When => Written.When(Date, StartTime);

    public string WhenAndWhere => Court is null ? When : $"{When} · {Court}";
}
