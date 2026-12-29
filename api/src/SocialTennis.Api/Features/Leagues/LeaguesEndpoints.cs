using SocialTennis.Api.Authentication;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.OpenApi;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Leagues;

public static class LeaguesEndpoints
{
    /// <summary>
    /// A route with no policy asks in its handler: the User must hold the Player (or, to take a request back, the
    /// partner it names) or, for the ladder and stats, have one in the League or run it. Anyone else gets a 404.
    /// </summary>
    public static IEndpointRouteBuilder MapLeaguesEndpoints(this IEndpointRouteBuilder app)
    {
        var club = app.MapGroup("/clubs/{clubId:guid}/leagues");

        club.MapGet("", GetClubLeagues.HandleAsync)
            .RequireAuthorization(Policies.ClubStaff)
            .WithName(nameof(GetClubLeagues));

        club.MapPost("", CreateLeague.HandleAsync)
            .RequireAuthorization(Policies.LeagueCreator)
            .ValidatesBody<CreateLeagueRequest, CreateLeagueRequest.Validator>()
            .WithName(nameof(CreateLeague));

        club.MapDelete("/{leagueId:guid}", DeleteLeague.HandleAsync)
            .RequireAuthorization(Policies.Admin)
            .WithName(nameof(DeleteLeague));

        var league = app.MapGroup("/leagues/{leagueId:guid}");

        league.MapGet("", GetLeague.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .WithName(nameof(GetLeague));

        league.MapPut("", RenameLeague.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ValidatesBody<RenameLeagueRequest, RenameLeagueRequest.Validator>()
            .WithName(nameof(RenameLeague));

        league.MapPut("/substitutes", SetSubstitutesAllowed.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ValidatesBody<SetSubstitutesAllowedRequest, SetSubstitutesAllowedRequest.Validator>()
            .WithName(nameof(SetSubstitutesAllowed));

        league.MapPut("/confirm-scores", SetConfirmScores.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ValidatesBody<SetConfirmScoresRequest, SetConfirmScoresRequest.Validator>()
            .WithName(nameof(SetConfirmScores));

        league.MapPut("/managers/{userId:guid}", AssignLeagueManager.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ProducesRefusal()
            .WithName(nameof(AssignLeagueManager));

        league.MapDelete("/managers/{userId:guid}", UnassignLeagueManager.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ProducesRefusal()
            .WithName(nameof(UnassignLeagueManager));

        league.MapGet("/addable-managers", GetLeagueAddableManagers.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .WithName(nameof(GetLeagueAddableManagers));

        league.MapGet("/addable-players", GetAddablePlayers.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .WithName(nameof(GetAddablePlayers));

        league.MapPut("/participants/{playerId:guid}", AddLeagueParticipant.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ProducesRefusal()
            .WithName(nameof(AddLeagueParticipant));

        league.MapDelete("/participants/{playerId:guid}", RemoveLeagueParticipant.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ProducesRefusal()
            .WithName(nameof(RemoveLeagueParticipant));

        league.MapPost("/teams", PairTeam.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ValidatesBody<PairTeamRequest, PairTeamRequest.Validator>()
            .ProducesRefusal()
            .WithName(nameof(PairTeam));

        league.MapDelete("/teams/{teamId:guid}", UnpairTeam.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ProducesRefusal()
            .WithName(nameof(UnpairTeam));

        league.MapGet("/start", GetLeagueStart.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ProducesRefusal()
            .WithName(nameof(GetLeagueStart));

        league.MapPost("/start", StartLeague.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ValidatesBody<StartLeagueRequest, StartLeagueRequest.Validator>()
            .ProducesRefusal()
            .WithName(nameof(StartLeague));

        league.MapGet("/close", GetStageClose.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ProducesRefusal()
            .WithName(nameof(GetStageClose));

        league.MapPost("/close", CloseStage.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ValidatesBody<CloseStageRequest, CloseStageRequest.Validator>()
            .ProducesRefusal()
            .WithName(nameof(CloseStage));

        league.MapPost("/moves", MoveTeam.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ValidatesBody<MoveTeamRequest, MoveTeamRequest.Validator>()
            .ProducesRefusal()
            .WithName(nameof(MoveTeam));

        league.MapGet("/stats", GetLeagueStats.HandleAsync)
            .WithName(nameof(GetLeagueStats));

        league.MapGet("/ladder", GetLeagueLadder.HandleAsync)
            .WithName(nameof(GetLeagueLadder));

        league.MapPut("/players/{playerId:guid}/tie-marks", MarkTie.HandleAsync)
            .ValidatesBody<MarkTieRequest, MarkTieRequest.Validator>()
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesRefusal()
            .WithName(nameof(MarkTie));

        league.MapPost("/players/{playerId:guid}/withdrawal", AskToWithdraw.HandleAsync)
            .ProducesRefusal()
            .WithName(nameof(AskToWithdraw));

        league.MapDelete("/players/{playerId:guid}/withdrawal", CancelWithdrawal.HandleAsync)
            .WithName(nameof(CancelWithdrawal));

        league.MapPut("/withdrawals/{requestId:guid}", DecideWithdrawal.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ValidatesBody<DecideWithdrawalRequest, DecideWithdrawalRequest.Validator>()
            .ProducesRefusal()
            .WithName(nameof(DecideWithdrawal));

        league.MapPut("/teams/{teamId:guid}/withdrawal", WithdrawTeam.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ProducesRefusal()
            .WithName(nameof(WithdrawTeam));

        league.MapPut("/teams/{teamId:guid}/partner", SwapPartner.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ValidatesBody<SwapPartnerRequest, SwapPartnerRequest.Validator>()
            .ProducesRefusal()
            .WithName(nameof(SwapPartner));

        league.MapPut("/teams/{teamId:guid}/leaving", PartnerLeavesAtClose.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ValidatesBody<PartnerLeavesAtCloseRequest, PartnerLeavesAtCloseRequest.Validator>()
            .ProducesRefusal()
            .WithName(nameof(PartnerLeavesAtClose));

        league.MapDelete("/teams/{teamId:guid}/leaving", CancelPartnerLeaving.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ProducesRefusal()
            .WithName(nameof(CancelPartnerLeaving));

        league.MapGet("/players/{playerId:guid}/availability", GetAvailability.HandleAsync)
            .WithName(nameof(GetAvailability));

        league.MapPut("/players/{playerId:guid}/availability", SetAvailability.HandleAsync)
            .ValidatesBody<SetAvailabilityRequest, SetAvailabilityRequest.Validator>()
            .ProducesRefusal()
            .WithName(nameof(SetAvailability));

        league.MapPost("/join-requests/{playerId:guid}", AskToJoinLeague.HandleAsync)
            .ProducesRefusal()
            .WithName(nameof(AskToJoinLeague));

        league.MapDelete("/join-requests/{playerId:guid}", TakeBackLeagueJoinRequest.HandleAsync)
            .ProducesRefusal()
            .WithName(nameof(TakeBackLeagueJoinRequest));

        league.MapPut("/join-requests/{playerId:guid}/approval", ApproveLeagueJoinRequest.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ProducesRefusal()
            .WithName(nameof(ApproveLeagueJoinRequest));

        league.MapPut("/join-requests/{playerId:guid}/rejection", RejectLeagueJoinRequest.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ProducesRefusal()
            .WithName(nameof(RejectLeagueJoinRequest));

        app.MapGet("/players/{playerId:guid}/leagues", GetPlayerLeagues.HandleAsync)
            .WithName(nameof(GetPlayerLeagues));

        app.MapGet("/players/{playerId:guid}/games", GetPlayerGames.HandleAsync)
            .WithName(nameof(GetPlayerGames));

        return app;
    }
}
