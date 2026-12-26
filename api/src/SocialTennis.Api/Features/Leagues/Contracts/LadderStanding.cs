using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>
/// Teams the tie-breaks don't separate share a Rank. Points is null unless the League ranks by bonus points. Move is
/// null while nothing in the Division has a Score, or a tie leaves it open.
/// </summary>
public record LadderStanding(
    Guid TeamId, int Rank, int Played, int Won, int Lost, int GamesFor, int GamesAgainst, bool Tied, StandingMove? Move, int? Points = null);
