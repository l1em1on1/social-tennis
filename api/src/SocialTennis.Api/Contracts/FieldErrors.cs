using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Contracts;

/// <summary>
/// A validation problem with each field's codes beside its messages, by wire name
/// (<see cref="OpenApi.FieldErrorsTransformer"/> puts them in the contract).
/// </summary>
public static class FieldErrors
{
    public const string Extension = "codes";

    public static ValidationProblem Problem(IEnumerable<KeyValuePair<string, FieldProblem>> problems)
    {
        var fields = problems.ToLookup(p => p.Key, p => p.Value);
        return TypedResults.ValidationProblem(
            fields.ToDictionary(field => field.Key, field => field.Select(p => p.Message).ToArray()),
            extensions: new Dictionary<string, object?>
            {
                [Extension] = fields.ToDictionary(
                    field => field.Key,
                    field => field.Select(p => new FieldError(p.Code, p.Limit, p.Min, p.Stage, p.StageStart, p.Date, p.ChangesFrom, p.Division)).ToArray()),
            });
    }

    public static ValidationProblem Problem(string field, FieldProblem problem) =>
        Problem([KeyValuePair.Create(field, problem)]);
}
