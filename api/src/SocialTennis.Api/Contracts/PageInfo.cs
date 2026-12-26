namespace SocialTennis.Api.Contracts;

/// <summary>
/// The list-level facts every list endpoint carries (ADR-0010). Total ignores the paging window. Limit is null when the
/// list isn't paged.
/// </summary>
public record PageInfo(int Total, int Offset = 0, int? Limit = null);
