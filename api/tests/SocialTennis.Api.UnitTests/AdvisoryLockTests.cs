using SocialTennis.Api.Data;

namespace SocialTennis.Api.UnitTests;

public class AdvisoryLockTests
{
    /// <summary>During a deploy the old API and the new one take the same locks, so a number that changed would let both in.</summary>
    [Fact]
    public void Every_lock_keeps_its_number()
    {
        Dictionary<AdvisoryLock, int> numbers = new()
        {
            [AdvisoryLock.Admission] = 1_160_001,
            [AdvisoryLock.LeagueEntry] = 1_160_002,
            [AdvisoryLock.AdminRole] = 1_160_003,
            [AdvisoryLock.SignInLinks] = 1_160_004,
            [AdvisoryLock.LeagueResults] = 1_160_005,
            [AdvisoryLock.DefaultTimes] = 1_160_006,
            [AdvisoryLock.Social] = 1_160_007,
            [AdvisoryLock.PastResults] = 1_160_009,
            [AdvisoryLock.Coaching] = 1_160_010,
            [AdvisoryLock.ClubRatings] = 1_160_011,
            [AdvisoryLock.Challenge] = 1_160_012,
        };

        Assert.Equal(numbers, Enum.GetValues<AdvisoryLock>().ToDictionary(on => on, on => (int)on));
    }
}
