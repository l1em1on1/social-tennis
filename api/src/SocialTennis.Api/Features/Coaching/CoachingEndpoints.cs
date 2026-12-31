using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Features.Coaching.Contracts;
using SocialTennis.Api.OpenApi;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Coaching;

public static class CoachingEndpoints
{
    /// <summary>A week is named by its date, in the Club's time zone (ADR-0016).</summary>
    public static IEndpointRouteBuilder MapCoachingEndpoints(this IEndpointRouteBuilder app)
    {
        // The signed-in User's own Clubs' coaching, so no policy.
        app.MapGet("/coaching", GetMemberCoaching.HandleAsync)
            .WithName(nameof(GetMemberCoaching));

        var club = app.MapGroup("/clubs/{clubId:guid}/coaching");

        club.MapGet("", GetClubCoaching.HandleAsync)
            .RequireAuthorization(Policies.CoachingManager)
            .WithName(nameof(GetClubCoaching));

        club.MapPost("/sessions", CreateCoachingSession.HandleAsync)
            .RequireAuthorization(Policies.CoachingManager)
            .ValidatesBody<CreateCoachingSessionRequest, CreateCoachingSessionRequest.Validator>()
            .WithName(nameof(CreateCoachingSession));

        club.MapPut("/sessions/{sessionId:guid}", UpdateCoachingSession.HandleAsync)
            .RequireAuthorization(Policies.CoachingManager)
            .ValidatesBody<UpdateCoachingSessionRequest, UpdateCoachingSessionRequest.Validator>()
            .ProducesRefusal()
            .WithName(nameof(UpdateCoachingSession));

        club.MapDelete("/sessions/{sessionId:guid}", RemoveCoachingSession.HandleAsync)
            .RequireAuthorization(Policies.CoachingManager)
            .ProducesRefusal()
            .WithName(nameof(RemoveCoachingSession));

        club.MapGet("/sessions/{sessionId:guid}/other-replies", GetCoachingOtherReplies.HandleAsync)
            .RequireAuthorization(Policies.CoachingManager)
            .WithName(nameof(GetCoachingOtherReplies));

        club.MapPut("/sessions/{sessionId:guid}/weeks/{date:datetime}/cancelled", CancelCoachingWeek.HandleAsync)
            .RequireAuthorization(Policies.CoachingManager)
            .ProducesRefusal()
            .WithName(nameof(CancelCoachingWeek));

        club.MapDelete("/sessions/{sessionId:guid}/weeks/{date:datetime}/cancelled", UncancelCoachingWeek.HandleAsync)
            .RequireAuthorization(Policies.CoachingManager)
            .ProducesRefusal()
            .WithName(nameof(UncancelCoachingWeek));

        // The handler checks the User holds the Player, a member: a 404 to anyone else.
        club.MapPut("/sessions/{sessionId:guid}/weeks/{date:datetime}/players/{playerId:guid}", ReplyToCoachingWeek.HandleAsync)
            .ValidatesBody<ReplyToCoachingWeekRequest, ReplyToCoachingWeekRequest.Validator>()
            .ProducesRefusal()
            .WithName(nameof(ReplyToCoachingWeek));

        // The same check in the handler.
        club.MapPut("/sessions/{sessionId:guid}/followers/{playerId:guid}", SetCoachingFollow.HandleAsync)
            .ValidatesBody<SetFollowRequest, SetFollowRequest.Validator>()
            .WithName(nameof(SetCoachingFollow));

        club.MapPost("/coaches", AddCoach.HandleAsync)
            .RequireAuthorization(Policies.CoachingManager)
            .ValidatesBody<AddCoachRequest, AddCoachRequest.Validator>()
            .WithName(nameof(AddCoach));

        club.MapPut("/coaches/{coachId:guid}", UpdateCoach.HandleAsync)
            .RequireAuthorization(Policies.CoachingManager)
            .ValidatesBody<UpdateCoachRequest, UpdateCoachRequest.Validator>()
            .WithName(nameof(UpdateCoach));

        club.MapDelete("/coaches/{coachId:guid}", RemoveCoach.HandleAsync)
            .RequireAuthorization(Policies.CoachingManager)
            .WithName(nameof(RemoveCoach));

        return app;
    }
}
