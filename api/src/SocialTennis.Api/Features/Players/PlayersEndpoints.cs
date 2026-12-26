using SocialTennis.Api.Features.Players.Contracts;
using SocialTennis.Api.OpenApi;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Players;

public static class PlayersEndpoints
{
    /// <summary>
    /// Every route is scoped to the caller: there is no way to list another User's Players or change them.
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
            .ProducesRefusal()
            .WithName(nameof(CreatePlayer));

        group.MapPut("/{playerId:guid}", UpdatePlayer.HandleAsync)
            .ValidatesBody<UpdatePlayerRequest, UpdatePlayerRequest.Validator>()
            .WithName(nameof(UpdatePlayer));

        group.MapGet("/{playerId:guid}/default-times", GetDefaultTimes.HandleAsync)
            .WithName(nameof(GetDefaultTimes));

        group.MapPut("/{playerId:guid}/default-times", SetDefaultTimes.HandleAsync)
            .ValidatesBody<SetDefaultTimesRequest, SetDefaultTimesRequest.Validator>()
            .WithName(nameof(SetDefaultTimes));

        group.MapDelete("/{playerId:guid}/clubs/{clubId:guid}", LeaveClub.HandleAsync)
            .WithName(nameof(LeaveClub));

        return app;
    }
}
