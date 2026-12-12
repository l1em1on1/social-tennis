using SocialTennis.Api.Authentication;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.OpenApi;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Leagues;

public static class LeaguesEndpoints
{
    /// <summary>
    /// Leagues. Creating, adding Players and deciding Join Requests
    /// are a Manager's, by the policy each route names (ADR-0017). Asking to join, taking a
    /// request back, listing partners and listing a Player's Leagues are the
    /// Player holder's.
    /// </summary>
    public static IEndpointRouteBuilder MapLeaguesEndpoints(this IEndpointRouteBuilder app)
    {
        // The 409s are declared by hand: a ProblemHttpResult in a Results<>
        // union carries no status of its own for the OpenAPI document.
        var club = app.MapGroup("/clubs/{clubId:guid}/leagues");

        club.MapGet("", GetClubLeagues.HandleAsync)
            .RequireAuthorization(Policies.ClubStaff)
            .WithName(nameof(GetClubLeagues));

        club.MapPost("", CreateLeague.HandleAsync)
            .RequireAuthorization(Policies.LeagueCreator)
            .ValidatesBody<CreateLeagueRequest, CreateLeagueRequest.Validator>()
            .WithName(nameof(CreateLeague));

        var league = app.MapGroup("/leagues/{leagueId:guid}");

        league.MapGet("", GetLeague.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .WithName(nameof(GetLeague));

        league.MapPut("", RenameLeague.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ValidatesBody<RenameLeagueRequest, RenameLeagueRequest.Validator>()
            .WithName(nameof(RenameLeague));

        // Whether a Player may stand in for a regular in one of its Games: the Manager's, at any time.
        league.MapPut("/substitutes", SetSubstitutesAllowed.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ValidatesBody<SetSubstitutesAllowedRequest, SetSubstitutesAllowedRequest.Validator>()
            .WithName(nameof(SetSubstitutesAllowed));

        // Who runs it: a manager of its Club to say, or its own managers, who add only League managers.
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

        // The ladder: the League's Players while they're in its Club, and its Managers; anyone else, a 404.
        league.MapGet("/ladder", GetLeagueLadder.HandleAsync)
            .WithName(nameof(GetLeagueLadder));

        // A Foursomes tie the Division's Players settle: a Player they hold, in that Division.
        league.MapPut("/tie-marks", MarkTie.HandleAsync)
            .ValidatesBody<MarkTieRequest, MarkTieRequest.Validator>()
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesRefusal()
            .WithName(nameof(MarkTie));

        // Withdrawal: a Player asks for a Player they hold, and cancels while it waits; the Manager decides,
        // or withdraws a Team directly.
        league.MapPost("/withdrawals", AskToWithdraw.HandleAsync)
            .ValidatesBody<AskToWithdrawRequest, AskToWithdrawRequest.Validator>()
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

        // The partner swap: a doubles Team keeps its place with a new partner, now or at the close.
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
            .WithName(nameof(CancelPartnerLeaving));

        // A Player's free days this Stage: a Player the User holds, in the League; theirs alone.
        league.MapGet("/players/{playerId:guid}/availability", GetAvailability.HandleAsync)
            .WithName(nameof(GetAvailability));

        league.MapPut("/players/{playerId:guid}/availability", SetAvailability.HandleAsync)
            .ValidatesBody<SetAvailabilityRequest, SetAvailabilityRequest.Validator>()
            .ProducesRefusal()
            .WithName(nameof(SetAvailability));

        // The Player's side: any signed-in User, for a Player they hold.
        league.MapPost("/join-requests", AskToJoinLeague.HandleAsync)
            .ValidatesBody<AskToJoinLeagueRequest, AskToJoinLeagueRequest.Validator>()
            .ProducesRefusal()
            .WithName(nameof(AskToJoinLeague));

        // Taken back by the Player who asked or the partner named.
        league.MapDelete("/join-requests/{playerId:guid}", TakeBackLeagueJoinRequest.HandleAsync)
            .ProducesRefusal()
            .WithName(nameof(TakeBackLeagueJoinRequest));

        // Who a Player could ask to join a doubles League with: ?playerId= names the Player.
        league.MapGet("/partners", GetLeaguePartners.HandleAsync)
            .ProducesRefusal()
            .WithName(nameof(GetLeaguePartners));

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

        // Home: the Player's Games this Stage, by League.
        app.MapGet("/players/{playerId:guid}/games", GetPlayerGames.HandleAsync)
            .WithName(nameof(GetPlayerGames));

        return app;
    }
}
