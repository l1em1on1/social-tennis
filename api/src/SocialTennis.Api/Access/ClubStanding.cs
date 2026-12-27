namespace SocialTennis.Api.Access;

/// <summary>TimeZone is the Club's, for what day it is there (ADR-0016).</summary>
public sealed record ClubStanding(
    Guid ClubId, string Name, bool CanManage, bool CanCreateLeagues, bool CanCreateSocials, bool CanManageCoaching, string TimeZone);
