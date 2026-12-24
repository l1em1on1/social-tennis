using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Games;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// What a <see cref="SubstituteNotNeeded"/> says, on any channel: who isn't needed, for which match, and its League and
/// Club. Not the Game's Date, which may still change while this is kept. It links to Home: a Substitute from outside the
/// League can't see the Game once they're out of it (<see cref="GameAccess"/>).
/// </summary>
/// <remarks>Nothing when they play the Game after all, or it has gone or won't be played.</remarks>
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

        return new NotificationMessage(
            NotificationSubject.Substitute(gameId, substituteId),
            "You're not needed as a sub any more",
            "You're not needed as a sub any more",
            [
                $"{name} was going to stand in, and doesn't need to now.",
                game.Match,
                game.Where,
            ],
            new NotificationLink("See your games", "/"),
            []);
    }
}
