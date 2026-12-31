using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Validation;

public static class TextRules
{
    /// <summary>
    /// No control characters (NUL, newlines, tabs and the rest). Postgres
    /// refuses a NUL in text, which would surface as a 500, and none of
    /// them belongs in a name or an email address.
    /// </summary>
    public static bool HasNoControlCharacters(string value) => !value.Any(char.IsControl);

    public const string ControlCharacterMessage = "Use letters, numbers, spaces and punctuation only.";

    public static readonly FieldProblem ControlCharacters = new(FieldErrorCode.OddCharacters, ControlCharacterMessage);

    /// <summary>
    /// Null when blank. A form sends a line break as two characters where its box counted one (HTML, "maxlength").
    /// </summary>
    public static string? Lines(string? text) =>
        text?.ReplaceLineEndings("\n").Replace('\t', ' ').Trim() is { Length: > 0 } lines ? lines : null;

    /// <summary>Text of several lines, saved as <see cref="Lines"/> gives it.</summary>
    public static void AtMostLines<T>(this IRuleBuilderInitial<T, string?> rule, int maxLength, string field) =>
        rule.Cascade(CascadeMode.Stop)
            .Must(text => (Lines(text)?.Length ?? 0) <= maxLength)
            .WithProblem(new FieldProblem(FieldErrorCode.TextTooLong, $"The most is {maxLength} characters.", maxLength))
            .Must(text => Lines(text) is not { } lines || !lines.Any(c => char.IsControl(c) && c != '\n'))
            .WithProblem(ControlCharacters)
            .OverridePropertyName(field);
}
