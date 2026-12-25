using SocialTennis.Api.Features.Notifications.Contracts;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Notifications;

public static class NotificationsEndpoints
{
    /// <summary>
    /// The signed-in User's Notifications in the app, and their own switches (ADR-0040): on unless they turn them off, on
    /// Profiles. Any signed-in User, about themselves only: there is no User id in the path.
    /// </summary>
    public static IEndpointRouteBuilder MapNotificationsEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/notifications");

        group.MapGet("/preference", GetNotificationPreference.HandleAsync)
            .WithName(nameof(GetNotificationPreference));

        group.MapPut("/preference", SetNotificationPreference.HandleAsync)
            .ValidatesBody<SetNotificationPreferenceRequest, SetNotificationPreferenceRequest.Validator>()
            .WithName(nameof(SetNotificationPreference));

        // The groups Domain/NotificationGroups.cs has.
        group.MapPut("/preference/groups/{group:regex(^(Games|Socials|Leagues|Managing)$)}", SetNotificationGroup.HandleAsync)
            .ValidatesBody<SetNotificationGroupRequest, SetNotificationGroupRequest.Validator>()
            .WithName(nameof(SetNotificationGroup));

        group.MapGet("", GetNotifications.HandleAsync)
            .WithName(nameof(GetNotifications));

        group.MapGet("/unread-count", GetUnreadNotificationCount.HandleAsync)
            .WithName(nameof(GetUnreadNotificationCount));

        group.MapPut("/read", MarkNotificationsRead.HandleAsync)
            .ValidatesBody<MarkNotificationsReadRequest, MarkNotificationsReadRequest.Validator>()
            .WithName(nameof(MarkNotificationsRead));

        // The phone or browser asking, which its session tells apart: nobody names a device in a path.
        group.MapGet("/device", GetPushDevice.HandleAsync)
            .WithName(nameof(GetPushDevice));

        group.MapPut("/device", SetPushDevice.HandleAsync)
            .ValidatesBody<SetPushDeviceRequest, SetPushDeviceRequest.Validator>()
            .WithName(nameof(SetPushDevice));

        group.MapDelete("/device", RemovePushDevice.HandleAsync)
            .WithName(nameof(RemovePushDevice));

        return app;
    }
}
