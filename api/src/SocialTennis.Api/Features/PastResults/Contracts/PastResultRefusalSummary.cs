using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.PastResults.Contracts;

/// <summary>Row is as the spreadsheet numbers it.</summary>
public record PastResultRefusalSummary(PastResultSheet Sheet, int Row, PastResultRefusalReason Reason);
