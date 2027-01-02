namespace SocialTennis.Api.Features.Games.Contracts;

public interface IScoreEntry : ISetsEntry
{
    /// <summary>In the Club's time zone (ADR-0016).</summary>
    DateOnly PlayedOn { get; }
}
