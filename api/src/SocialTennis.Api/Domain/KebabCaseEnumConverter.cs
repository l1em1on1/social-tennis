using System.Text.Json;
using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

/// <summary>An enum whose values are kebab-case on the wire.</summary>
public sealed class KebabCaseEnumConverter<T>() : JsonStringEnumConverter<T>(JsonNamingPolicy.KebabCaseLower)
    where T : struct, Enum;
