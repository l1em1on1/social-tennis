using System.Security.Cryptography;

namespace SocialTennis.Api.Authentication;

/// <summary>
/// For signing in where the link can't be opened: an app on an iPhone's Home Screen keeps its own cookies, and a link
/// in an email opens in the browser (ADR-0004).
/// Short enough to type, so on its own it could be guessed. It works only with the request key, a full-length secret
/// given to the browser that asked, and only for <see cref="MaxTries"/> tries.
/// </summary>
public static class SignInCodes
{
    /// <summary>How many codes one request's key may try, right or wrong.</summary>
    public const int MaxTries = 5;

    /// <summary>How many of a browser's requests one code is tried against. The web keeps no more (`src/lib/sign-in-requests.ts`).</summary>
    public const int MaxRequests = 10;

    private const int Digits = 8;

    public static string New() => RandomNumberGenerator.GetString("0123456789", Digits);

    public static string ForReading(string code) => $"{code[..(Digits / 2)]} {code[(Digits / 2)..]}";

    /// <summary>
    /// The only form stored. Hashed with the request key, which isn't stored: a hash of eight digits alone could be
    /// reversed by trying them all. Spaces typed or pasted with the code don't count.
    /// </summary>
    public static string Hash(string requestKey, string code) =>
        Tokens.Hash($"{requestKey}:{string.Concat(code.Where(c => !char.IsWhiteSpace(c)))}");
}
