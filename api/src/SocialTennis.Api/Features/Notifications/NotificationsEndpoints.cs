using SocialTennis.Api.Features.Notifications.Contracts;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Notifications;

public static class NotificationsEndpoints
{
    /// <summary>The signed-in User's own only: there is no User id in the path (ADR-0040).</summary>
    public static IEndpointRouteBuilder MapNotificationsEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/notifications");

        group.MapGet("/preference", GetNotificationPreference.HandleAsync)
            .WithName(nameof(GetNotificationPreference));

        group.MapPut("/preference", SetNotificationPreference.HandleAsync)
            .ValidatesBody<SetNotificationPreferenceRequest, SetNotificationPreferenceRequest.Validator>()
            .WithName(nameof(SetNotificationPreference));

        group.MapPut("/preference/own-changes", SetOwnChangesPreference.HandleAsync)
            .ValidatesBody<SetOwnChangesPreferenceRequest, SetOwnChangesPreferenceRequest.Validator>()
            .WithName(nameof(SetOwnChangesPreference));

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
