using FluentValidation;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>Version is the confirmation's that the Player saw (ADR-0018).</summary>
public record QueryScoreRequest(
    DateOnly PlayedOn, IReadOnlyList<ScoreSet> Sets, int? RetirementWinner, uint Version, string? Note = null) : IScoreEntry
{
    public sealed class Validator : AbstractValidator<QueryScoreRequest>
    {
        public Validator()
        {
            Include(new IScoreEntry.Validator());
            RuleFor(request => request.Note)
                .Must(note => (note?.Trim().Length ?? 0) <= ScoreConfirmation.NoteMaxLength)
                .WithProblem(new FieldProblem(
                    FieldErrorCode.NoteTooLong, $"Keep the note to {ScoreConfirmation.NoteMaxLength} characters.", ScoreConfirmation.NoteMaxLength))
                .OverridePropertyName("note");
        }
    }
}
