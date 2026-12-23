namespace SocialTennis.Api.Features.Notifications.Contracts;

/// <summary>Whether notifications come to the phone or browser asking.</summary>
/// <param name="On">True when this session turned it on, and it still is.</param>
/// <param name="PublicKey">What the browser needs to turn it on (<c>applicationServerKey</c>); null when this deployment has no push.</param>
public record GetPushDeviceResponse(bool On, string? PublicKey);
