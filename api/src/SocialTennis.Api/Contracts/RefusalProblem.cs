using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Contracts;

/// <summary>The body of a 409, as the contract describes it: what <see cref="Refusals.Conflict"/> sends.</summary>
public record RefusalProblem(RefusalCode Type, string Title, int Status, string? Detail = null);
