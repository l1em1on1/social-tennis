using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.PastResults.Contracts;

/// <summary>A row not read: its sheet, its row as the spreadsheet numbers it, and why.</summary>
public record PastResultRefusalSummary(PastResultSheet Sheet, int Row, PastResultRefusalReason Reason);
