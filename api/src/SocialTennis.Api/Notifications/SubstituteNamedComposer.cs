using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Games;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

public sealed class SubstituteNamedComposer(TennisDbContext db) : NotificationComposer<SubstituteNamed>
{
    public override async Task<NotificationMessage?> ComposeAsync(SubstituteNamed named, CancellationToken cancellationToken)
    {
        var (gameId, substituteId, replacedPlayerId) = named;
        var lineup = await GameLineups.OfAsync(db, gameId, cancellationToken);
        if (lineup.Recorded
            || lineup.Substitutes.SingleOrDefault(e => e.PlayerId == substituteId && e.SubForPlayerId == replacedPlayerId) is not { SubFor: { } replaced } standIn
            || await GameNews.OfAsync(db, gameId, changedById: null, cancellationToken) is not { WontBePlayed: false } game)
        {
            return null;
        }

        return NotificationMessage.Of(
            GameWords.SubNamed(standIn.Name, replaced, game.Match, game.Where, game.Date, game.StartTime),
            NotificationSubject.Substitute(gameId, substituteId),
            GameNews.PathTo(gameId));
    }
}
