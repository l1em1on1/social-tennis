namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>
/// What waits on the Manager before the Stage can close (see CONTEXT.md,
/// Resolution Queue; #10): its Players see it too.
/// </summary>
/// <param name="UnscoredGameIds">Games with no Score that aren't marked not played: the Manager records or voids each.</param>
/// <param name="Ties">Ties that decide who moves, for the Manager to order at close.</param>
/// <param name="PartnersLeaving">
/// Doubles Teams whose partner leaves at the close (#21 part 4): the Manager names the new partner, or withdraws the
/// Team, before the Stage can close. None on the League's last Stage, which no new partner would play.
/// </param>
public record LadderAwaiting(IReadOnlyList<Guid> UnscoredGameIds, IReadOnlyList<LadderTie> Ties, IReadOnlyList<Guid> PartnersLeaving);
