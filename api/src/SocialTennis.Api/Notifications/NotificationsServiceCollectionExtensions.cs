using Microsoft.Extensions.Options;

namespace SocialTennis.Api.Notifications;

public static class NotificationsServiceCollectionExtensions
{
    /// <summary>
    /// Registers the notification seam (ADR-0040): <see cref="Notifier"/> for feature code, the queue that carries
    /// what it raises, the dispatcher, a composer for each kind, and the channels. Select the channels
    /// for each notification in <see cref="NotificationOptions.Routes"/>.
    /// </summary>
    public static IServiceCollection AddNotifications(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<NotificationOptions>()
            .Bind(configuration.GetSection(NotificationOptions.SectionName), binder => binder.ErrorOnUnknownConfiguration = true)
            .ValidateOnStart();

        services.AddSingleton<Notifier>();

        // The first queue: in memory, delivered by a background service after the request has answered.
        services.AddSingleton<InProcessNotificationQueue>();
        services.AddSingleton<INotificationQueue>(provider => provider.GetRequiredService<InProcessNotificationQueue>());
        services.AddHostedService(provider => provider.GetRequiredService<InProcessNotificationQueue>());

        services.AddScoped<NotificationDispatcher>();

        // One composer for each kind of notification: what it says, the same on every channel.
        services.AddScoped<INotificationComposer, GameDateAgreedComposer>();
        services.AddScoped<INotificationComposer, GameDateClearedComposer>();
        services.AddScoped<INotificationComposer, GameScoredComposer>();
        services.AddScoped<INotificationComposer, SubstituteNamedComposer>();
        services.AddScoped<INotificationComposer, SubstituteNotNeededComposer>();
        services.AddScoped<INotificationComposer, ApprovalWaitingComposer>();
        services.AddScoped<INotificationComposer, ClubJoinAnsweredComposer>();
        services.AddScoped<INotificationComposer, LeagueRequestWaitingComposer>();
        services.AddScoped<INotificationComposer, LeagueJoinAnsweredComposer>();
        services.AddScoped<INotificationComposer, WithdrawalAnsweredComposer>();
        services.AddScoped<INotificationComposer, LeagueStageOpenedComposer>();
        services.AddScoped<INotificationComposer, SocialInvitedComposer>();
        services.AddScoped<INotificationComposer, SocialWeekOpenedComposer>();
        services.AddScoped<INotificationComposer, SocialPlayersWantedComposer>();
        services.AddScoped<INotificationComposer, SocialWeekCancelledComposer>();
        services.AddScoped<INotificationComposer, SocialWeekMovedComposer>();
        services.AddScoped<INotificationComposer, SocialPlaceGivenComposer>();
        services.AddScoped<INotificationComposer, SocialPlaceLostComposer>();
        services.AddScoped<INotificationComposer, SocialListTakenOffComposer>();
        services.AddScoped<INotificationComposer, SocialGapComposer>();

        // The channels, each telling Users its own way.
        services.AddScoped<INotificationChannel, InAppChannel>();
        services.AddScoped<INotificationChannel, EmailChannel>();
        services.AddPush(configuration);

        return services;
    }

    private static void AddPush(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<PushOptions>()
            .Bind(configuration.GetSection(PushOptions.SectionName))
            .ValidateOnStart();
        services.AddSingleton<IValidateOptions<PushOptions>, PushOptionsValidator>();

        services.AddHttpClient(PushChannel.ClientName, client => client.Timeout = TimeSpan.FromSeconds(10))
            // The factory logs each request's address, which here is a device's own.
            .RemoveAllLoggers()
            // Followed, a redirect would leave the push services a device's address was checked against (PushServices).
            .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler { AllowAutoRedirect = false });
        services.AddScoped<INotificationChannel, PushChannel>();
    }
}
