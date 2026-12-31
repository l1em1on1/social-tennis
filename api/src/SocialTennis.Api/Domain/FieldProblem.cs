namespace SocialTennis.Api.Domain;

/// <summary>Message is for a developer: members read the web's words for the code.</summary>
public sealed record FieldProblem(
    FieldErrorCode Code, string Message, int? Limit = null, int? Min = null, int? Stage = null, DateOnly? StageStart = null,
    DateOnly? Date = null, DateOnly? ChangesFrom = null, int? Division = null);
