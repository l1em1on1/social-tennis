using SocialTennis.Api.Authentication;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.OpenApi;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Clubs;

public static class ClubsEndpoints
{
    public static IEndpointRouteBuilder MapClubsEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/clubs");

        // Empty pattern, not "/": the group prefix is the whole route, and "/"
        // would combine to "/clubs/".
        // The caller's own Clubs, managers' and Admins': a Player gets into a Club through its join link (#222).
        group.MapGet("", GetClubs.HandleAsync)
            .RequireAuthorization(Policies.AnyManager)
            .WithName(nameof(GetClubs));

        group.MapPost("", CreateClub.HandleAsync)
            .RequireAuthorization(Policies.Admin)
            .ValidatesBody<CreateClubRequest, CreateClubRequest.Validator>()
            .WithName(nameof(CreateClub));

        group.MapGet("/{clubId:guid}", GetClub.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .WithName(nameof(GetClub));

        group.MapPut("/{clubId:guid}", RenameClub.HandleAsync)
            .RequireAuthorization(Policies.Admin)
            .ValidatesBody<RenameClubRequest, RenameClubRequest.Validator>()
            .WithName(nameof(RenameClub));

        // Who manages the Club (#110): an Admin's to say.
        group.MapPut("/{clubId:guid}/managers/{userId:guid}", MakeClubManager.HandleAsync)
            .RequireAuthorization(Policies.Admin)
            .WithName(nameof(MakeClubManager));

        group.MapDelete("/{clubId:guid}/managers/{userId:guid}", RemoveClubManager.HandleAsync)
            .RequireAuthorization(Policies.Admin)
            .WithName(nameof(RemoveClubManager));

        // Who may create Leagues there (#220): the Club's managers to say.
        group.MapPut("/{clubId:guid}/league-managers/{userId:guid}", GrantLeagueManagerRole.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .ProducesRefusal()
            .WithName(nameof(GrantLeagueManagerRole));

        group.MapDelete("/{clubId:guid}/league-managers/{userId:guid}", RemoveLeagueManagerRole.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .WithName(nameof(RemoveLeagueManagerRole));

        // Who runs its Socials (#15): the Club's managers to say, as for League managers.
        group.MapPut("/{clubId:guid}/social-managers/{userId:guid}", GrantSocialManagerRole.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .ProducesRefusal()
            .WithName(nameof(GrantSocialManagerRole));

        group.MapDelete("/{clubId:guid}/social-managers/{userId:guid}", RemoveSocialManagerRole.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .WithName(nameof(RemoveSocialManagerRole));

        // A Manager's side of membership.
        group.MapGet("/{clubId:guid}/members", GetClubMembers.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .WithName(nameof(GetClubMembers));

        group.MapPut("/{clubId:guid}/members/{playerId:guid}/approval", ApproveClubMember.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .WithName(nameof(ApproveClubMember));

        group.MapDelete("/{clubId:guid}/members/{playerId:guid}", RemoveClubMember.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .WithName(nameof(RemoveClubMember));

        // A Player's Level in this Club (#340): each Club gives its own, to a member or someone asking to join.
        group.MapPut("/{clubId:guid}/members/{playerId:guid}/level", SetClubMemberLevel.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .ValidatesBody<SetClubMemberLevelRequest, SetClubMemberLevelRequest.Validator>()
            .WithName(nameof(SetClubMemberLevel));

        group.MapPost("/{clubId:guid}/players", AddClubPlayer.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .ValidatesBody<AddClubPlayerRequest, AddClubPlayerRequest.Validator>()
            .WithName(nameof(AddClubPlayer));

        group.MapGet("/{clubId:guid}/invites", GetClubInvites.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .WithName(nameof(GetClubInvites));

        group.MapPost("/{clubId:guid}/invites", InviteToClub.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .ValidatesBody<InviteToClubRequest, InviteToClubRequest.Validator>()
            .WithName(nameof(InviteToClub));

        group.MapDelete("/{clubId:guid}/invites/{inviteId:guid}", WithdrawClubInvite.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .WithName(nameof(WithdrawClubInvite));

        // The Club's join link (#222, ADR-0032): PUT turns it on and keeps a working code; reset makes a new one.
        group.MapGet("/{clubId:guid}/join-link", GetJoinLink.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .WithName(nameof(GetJoinLink));

        group.MapPut("/{clubId:guid}/join-link", TurnOnJoinLink.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .WithName(nameof(TurnOnJoinLink));

        group.MapPost("/{clubId:guid}/join-link/reset", ResetJoinLink.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .WithName(nameof(ResetJoinLink));

        group.MapDelete("/{clubId:guid}/join-link", TurnOffJoinLink.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .WithName(nameof(TurnOffJoinLink));

        // Its courts (#352): its managers list and change them; whoever sees its Socials sees them, to pick a Social's.
        group.MapGet("/{clubId:guid}/courts", GetClubCourts.HandleAsync)
            .RequireAuthorization(Policies.SocialViewer)
            .WithName(nameof(GetClubCourts));

        group.MapPost("/{clubId:guid}/courts", AddClubCourt.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .ValidatesBody<AddClubCourtRequest, AddClubCourtRequest.Validator>()
            .ProducesRefusal()
            .WithName(nameof(AddClubCourt));

        group.MapPut("/{clubId:guid}/courts/{courtId:guid}", UpdateClubCourt.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .ValidatesBody<UpdateClubCourtRequest, UpdateClubCourtRequest.Validator>()
            .ProducesRefusal()
            .WithName(nameof(UpdateClubCourt));

        // A Player's side: the link names its Club, and asking through it waits for a Manager.
        // The code travels in the body, as a sign-in token does: a path is logged, a body isn't.
        var links = app.MapGroup("/join-links");

        links.MapPost("/club", GetJoinLinkClub.HandleAsync)
            .ValidatesBody<GetJoinLinkClubRequest, GetJoinLinkClubRequest.Validator>()
            .WithName(nameof(GetJoinLinkClub));

        links.MapPut("/members/{playerId:guid}", JoinClub.HandleAsync)
            .ValidatesBody<JoinClubRequest, JoinClubRequest.Validator>()
            .WithName(nameof(JoinClub));

        return app;
    }
}
