using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Contracts;

/// <summary>What <see cref="Refusals.Conflict"/> sends, as the contract describes it.</summary>
public record RefusalProblem(RefusalCode Type, string Title, int Status, string? Detail = null);
