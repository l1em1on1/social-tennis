using SocialTennis.Api.Authentication;
using SocialTennis.Api.Features.Players.Contracts;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Players;

public static class PlayersEndpoints
{
    /// <summary>
    /// The signed-in User's own Players. Every route but the Level and Rating
    /// ones is scoped to the caller: there is no way to list another User's
    /// Players or change their Name or Gender.
    /// </summary>
    public static IEndpointRouteBuilder MapPlayersEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/players");

        group.MapGet("", GetPlayers.HandleAsync)
            .WithName(nameof(GetPlayers));

        group.MapPost("", CreatePlayer.HandleAsync)
            .ValidatesBody<CreatePlayerRequest, CreatePlayerRequest.Validator>()
            // Declared by hand: a ProblemHttpResult in a Results<> union
            // carries no status of its own for the OpenAPI document.
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithName(nameof(CreatePlayer));

        group.MapPut("/{playerId:guid}", UpdatePlayer.HandleAsync)
            .ValidatesBody<UpdatePlayerRequest, UpdatePlayerRequest.Validator>()
            .WithName(nameof(UpdatePlayer));

        // A Player's default times (#276): the time a picked day takes, in every League; the holder's alone.
        group.MapGet("/{playerId:guid}/default-times", GetDefaultTimes.HandleAsync)
            .WithName(nameof(GetDefaultTimes));

        group.MapPut("/{playerId:guid}/default-times", SetDefaultTimes.HandleAsync)
            .ValidatesBody<SetDefaultTimesRequest, SetDefaultTimesRequest.Validator>()
            .WithName(nameof(SetDefaultTimes));

        // The two routes here that aren't the holder's: Rating and Level are a
        // Club manager's to give, for a Player in a Club they run (#15).
        group.MapPut("/{playerId:guid}/rating", SetPlayerRating.HandleAsync)
            .RequireAuthorization(Policies.PlayerManager)
            .ValidatesBody<SetPlayerRatingRequest, SetPlayerRatingRequest.Validator>()
            .WithName(nameof(SetPlayerRating));

        group.MapPut("/{playerId:guid}/level", SetPlayerLevel.HandleAsync)
            .RequireAuthorization(Policies.PlayerManager)
            .ValidatesBody<SetPlayerLevelRequest, SetPlayerLevelRequest.Validator>()
            .WithName(nameof(SetPlayerLevel));

        // The Player's own way out. A Manager removing them is in ClubsEndpoints.
        group.MapDelete("/{playerId:guid}/clubs/{clubId:guid}", LeaveClub.HandleAsync)
            .WithName(nameof(LeaveClub));

        return app;
    }
}
