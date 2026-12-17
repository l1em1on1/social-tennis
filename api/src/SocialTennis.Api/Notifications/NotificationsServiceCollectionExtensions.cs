namespace SocialTennis.Api.Notifications;

public static class NotificationsServiceCollectionExtensions
{
    /// <summary>
    /// Registers the notification seam (ADR-0040): <see cref="Notifier"/> for feature code, the queue that carries
    /// what it raises, the dispatcher, a composer for each kind, and the channels. This is the only place that names
    /// a composer, a channel or the queue's implementation: a new kind is a record, its composer and one line here, a
    /// new channel a class and one line here, and a real queue service two lines.
    /// </summary>
    public static IServiceCollection AddNotifications(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<NotificationOptions>().Bind(configuration.GetSection(NotificationOptions.SectionName));

        services.AddSingleton<Notifier>();

        // The first queue: in memory, delivered by a background service after the request has answered.
        services.AddSingleton<InProcessNotificationQueue>();
        services.AddSingleton<INotificationQueue>(provider => provider.GetRequiredService<InProcessNotificationQueue>());
        services.AddHostedService(provider => provider.GetRequiredService<InProcessNotificationQueue>());

        services.AddScoped<NotificationDispatcher>();

        // One composer for each kind of notification: what it says, the same on every channel.
        services.AddScoped<INotificationComposer, GameDateAgreedComposer>();
        services.AddScoped<INotificationComposer, SocialInvitedComposer>();

        // The channels, each telling Users its own way. Email is the only one so far.
        services.AddScoped<INotificationChannel, EmailChannel>();

        return services;
    }
}
