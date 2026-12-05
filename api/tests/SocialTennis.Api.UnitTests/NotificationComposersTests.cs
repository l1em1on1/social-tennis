using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.UnitTests;

/// <summary>
/// The dispatcher picks a notification's composer by its type (ADR-0040), so a kind with no composer would be raised
/// and never sent. This keeps a new kind from being forgotten: every one has exactly one, registered.
/// </summary>
public class NotificationComposersTests
{
    [Fact]
    public void Every_kind_of_notification_has_one_composer_registered()
    {
        var services = new ServiceCollection();
        services.AddNotifications(new ConfigurationBuilder().Build());

        var composed = services
            .Where(descriptor => descriptor.ServiceType == typeof(INotificationComposer))
            .Select(descriptor => KindOf(descriptor.ImplementationType!))
            .OrderBy(kind => kind.FullName, StringComparer.Ordinal);
        var kinds = typeof(Notification).Assembly.GetTypes()
            .Where(type => type.IsSubclassOf(typeof(Notification)) && !type.IsAbstract)
            .OrderBy(kind => kind.FullName, StringComparer.Ordinal)
            .ToList();

        Assert.Contains(typeof(GameDateAgreed), kinds);
        Assert.Equal(kinds, composed);
    }

    /// <summary>The <c>T</c> of the <see cref="NotificationComposer{T}"/> a composer derives from.</summary>
    private static Type KindOf(Type composer)
    {
        for (var type = composer; type is not null; type = type.BaseType)
        {
            if (type.IsGenericType && type.GetGenericTypeDefinition() == typeof(NotificationComposer<>))
            {
                return type.GetGenericArguments()[0];
            }
        }

        throw new InvalidOperationException($"{composer.Name} isn't a NotificationComposer<T>.");
    }
}
