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
        // The caller's own Clubs, managers' and Admins': a Player gets into a Club through its join link.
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

        group.MapPut("/{clubId:guid}/managers/{userId:guid}", MakeClubManager.HandleAsync)
            .RequireAuthorization(Policies.Admin)
            .WithName(nameof(MakeClubManager));

        group.MapDelete("/{clubId:guid}/managers/{userId:guid}", RemoveClubManager.HandleAsync)
            .RequireAuthorization(Policies.Admin)
            .WithName(nameof(RemoveClubManager));

        // A League manager creates Leagues there.
        group.MapPut("/{clubId:guid}/league-managers/{userId:guid}", GrantLeagueManagerRole.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .ProducesRefusal()
            .WithName(nameof(GrantLeagueManagerRole));

        group.MapDelete("/{clubId:guid}/league-managers/{userId:guid}", RemoveLeagueManagerRole.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .WithName(nameof(RemoveLeagueManagerRole));

        // A Social manager creates Socials there.
        group.MapPut("/{clubId:guid}/social-managers/{userId:guid}", GrantSocialManagerRole.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .ProducesRefusal()
            .WithName(nameof(GrantSocialManagerRole));

        group.MapDelete("/{clubId:guid}/social-managers/{userId:guid}", RemoveSocialManagerRole.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .WithName(nameof(RemoveSocialManagerRole));

        group.MapGet("/{clubId:guid}/members", GetClubMembers.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .WithName(nameof(GetClubMembers));

        group.MapPut("/{clubId:guid}/members/{playerId:guid}/approval", ApproveClubMember.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .WithName(nameof(ApproveClubMember));

        group.MapDelete("/{clubId:guid}/members/{playerId:guid}", RemoveClubMember.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .WithName(nameof(RemoveClubMember));

        // A Player's Level in this Club: each Club gives its own, to a member or someone asking to join.
        group.MapPut("/{clubId:guid}/members/{playerId:guid}/level", SetClubMemberLevel.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .ValidatesBody<SetClubMemberLevelRequest, SetClubMemberLevelRequest.Validator>()
            .WithName(nameof(SetClubMemberLevel));

        // A member's Rating in this Club: each Club rates its own members (ADR-0044).
        group.MapPut("/{clubId:guid}/members/{playerId:guid}/rating", SetClubMemberRating.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .ValidatesBody<SetClubMemberRatingRequest, SetClubMemberRatingRequest.Validator>()
            .WithName(nameof(SetClubMemberRating));

        // Which Rating its draws and proposed ladders read: the typed one, or the one worked out from results (ADR-0044).
        group.MapPut("/{clubId:guid}/rating-switch", SetClubRatingSwitch.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .ValidatesBody<SetClubRatingSwitchRequest, SetClubRatingSwitchRequest.Validator>()
            .WithName(nameof(SetClubRatingSwitch));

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

        // The Club's join link (ADR-0032): PUT turns it on and keeps a working code; reset makes a new one.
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

        // Its courts: its managers list and change them; whoever sees its Socials sees them, to pick a Social's.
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

        // When a court is closed: its managers' to say, a heads-up for whoever picks courts (ADR-0045).
        group.MapPost("/{clubId:guid}/courts/{courtId:guid}/closures", AddCourtClosure.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .ValidatesBody<AddCourtClosureRequest, AddCourtClosureRequest.Validator>()
            .WithName(nameof(AddCourtClosure));

        group.MapPut("/{clubId:guid}/courts/{courtId:guid}/closures/{closureId:guid}", UpdateCourtClosure.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .ValidatesBody<UpdateCourtClosureRequest, UpdateCourtClosureRequest.Validator>()
            .WithName(nameof(UpdateCourtClosure));

        group.MapDelete("/{clubId:guid}/courts/{courtId:guid}/closures/{closureId:guid}", RemoveCourtClosure.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .WithName(nameof(RemoveCourtClosure));

        // A join link's code travels in the body, as a sign-in token does: a path is logged, a body isn't.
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
