namespace SocialTennis.Api.Features.Notifications.Contracts;

/// <summary>PublicKey is null when this deployment has no push.</summary>
public record GetPushDeviceResponse(bool On, string? PublicKey);
