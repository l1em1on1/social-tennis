using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Games;

namespace SocialTennis.Api.Notifications;

public sealed class SubstituteNamedComposer(TennisDbContext db) : NotificationComposer<SubstituteNamed>
{
    public override async Task<NotificationMessage?> ComposeAsync(SubstituteNamed named, CancellationToken cancellationToken)
    {
        var (gameId, substituteId, replacedPlayerId) = named;
        var lineup = await GameLineups.OfAsync(db, gameId, cancellationToken);
        if (lineup.Recorded
            || lineup.Substitutes.SingleOrDefault(e => e.PlayerId == substituteId && e.SubForPlayerId == replacedPlayerId) is not { } standIn
            || await GameNews.OfAsync(db, gameId, changedById: null, cancellationToken) is not { WontBePlayed: false } game)
        {
            return null;
        }

        var when = game.Date is { } date ? GameNews.When(date, game.StartTime) : null;
        return new NotificationMessage(
            NotificationSubject.Substitute(gameId, substituteId),
            when is null ? "You're in as a sub" : $"You're in as a sub: {when}",
            "You've been picked as a sub",
            [
                $"{standIn.Name} is playing for {standIn.SubFor}.",
                game.Match,
                when ?? "There's no date for it yet.",
                game.Where,
            ],
            GameNews.LinkTo(gameId),
            []);
    }
}
