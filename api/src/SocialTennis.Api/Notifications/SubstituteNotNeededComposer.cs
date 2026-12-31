using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Games;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// Links to Home: a Substitute from outside the League can't see the Game once they're out of it
/// (<see cref="GameAccess"/>).
/// </summary>
public sealed class SubstituteNotNeededComposer(TennisDbContext db) : NotificationComposer<SubstituteNotNeeded>
{
    public override async Task<NotificationMessage?> ComposeAsync(SubstituteNotNeeded notNeeded, CancellationToken cancellationToken)
    {
        var (gameId, substituteId) = notNeeded;
        var lineup = await GameLineups.OfAsync(db, gameId, cancellationToken);
        var name = await db.Players.Where(p => p.Id == substituteId).Select(p => p.Name).SingleOrDefaultAsync(cancellationToken);
        if (name is null
            || lineup.PlaysIn(substituteId)
            || await GameNews.OfAsync(db, gameId, changedById: null, cancellationToken) is not { WontBePlayed: false } game)
        {
            return null;
        }

        return NotificationMessage.Of(GameWords.SubNotNeeded(name, game.Match, game.Where), NotificationSubject.Substitute(gameId, substituteId), "/");
    }
}
