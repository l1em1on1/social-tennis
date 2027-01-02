using Microsoft.Extensions.Options;

namespace SocialTennis.Api.Notifications;

public static class NotificationsServiceCollectionExtensions
{
    public static IServiceCollection AddNotifications(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<NotificationOptions>()
            .Bind(configuration.GetSection(NotificationOptions.SectionName), binder => binder.ErrorOnUnknownConfiguration = true)
            .ValidateOnStart();

        services.AddSingleton<Notifier>();

        services.AddSingleton<InProcessNotificationQueue>();
        services.AddSingleton<INotificationQueue>(provider => provider.GetRequiredService<InProcessNotificationQueue>());
        services.AddHostedService(provider => provider.GetRequiredService<InProcessNotificationQueue>());

        services.AddScoped<NotificationDispatcher>();

        services.AddScoped<INotificationComposer, GameDateAgreedComposer>();
        services.AddScoped<INotificationComposer, GameDateClearedComposer>();
        services.AddScoped<INotificationComposer, GameScoredComposer>();
        services.AddScoped<INotificationComposer, ScoreToConfirmComposer>();
        services.AddScoped<INotificationComposer, ScoreQueriedComposer>();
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
        services.AddScoped<INotificationComposer, CoachingWeekCancelledComposer>();
        services.AddScoped<INotificationComposer, ChallengeMadeComposer>();
        services.AddScoped<INotificationComposer, ChallengeOnComposer>();
        services.AddScoped<INotificationComposer, ChallengeScoreEnteredComposer>();
        services.AddScoped<INotificationComposer, ChallengeChangedComposer>();
        services.AddScoped<INotificationComposer, ChallengeDeclinedComposer>();
        services.AddScoped<INotificationComposer, ChallengeCancelledComposer>();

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
