namespace SocialTennis.Api.Notifications;

public static class NotificationsServiceCollectionExtensions
{
    /// <summary>
    /// Registers the notification seam (ADR-0040): <see cref="INotifier"/> for feature code, the queue that carries
    /// what it raises, the dispatcher, and the channels. This is the only place that names a channel or the queue's
    /// implementation: a new channel is a class and one line here, and #360's queue replaces two lines.
    /// </summary>
    public static IServiceCollection AddNotifications(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<NotificationOptions>().Bind(configuration.GetSection(NotificationOptions.SectionName));

        services.AddSingleton<INotifier, Notifier>();

        // The first queue: in memory, delivered by a background service after the request has answered.
        services.AddSingleton<InProcessNotificationQueue>();
        services.AddSingleton<INotificationQueue>(provider => provider.GetRequiredService<InProcessNotificationQueue>());
        services.AddHostedService(provider => provider.GetRequiredService<InProcessNotificationQueue>());

        services.AddScoped<NotificationDispatcher>();

        // The channels, each telling Users its own way. Email is the only one until #360.
        services.AddScoped<INotificationChannel, EmailChannel>();

        return services;
    }
}
