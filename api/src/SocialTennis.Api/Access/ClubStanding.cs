namespace SocialTennis.Api.Access;

/// <summary>What a User may do in one Club: what <c>GET /clubs</c> says of each.</summary>
/// <param name="CanManage">Runs the Club: its members, its Leagues and who manages those.</param>
/// <param name="CanCreateLeagues">May create Leagues there.</param>
/// <param name="CanCreateSocials">May create Socials there (#15): its managers and its Social managers.</param>
/// <param name="TimeZone">The Club's, for what day it is there (ADR-0016).</param>
public sealed record ClubStanding(Guid ClubId, string Name, bool CanManage, bool CanCreateLeagues, bool CanCreateSocials, string TimeZone);
