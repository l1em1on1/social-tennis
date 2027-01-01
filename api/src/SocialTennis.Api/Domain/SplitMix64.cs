namespace SocialTennis.Api.Domain;

/// <summary>
/// SplitMix64, written out here rather than <see cref="Random"/>, so a seed gives the same numbers on every runtime.
/// </summary>
internal sealed class SplitMix64(ulong seed)
{
    private ulong state = seed;

    public int Below(int bound)
    {
        state += 0x9E3779B97F4A7C15;
        var z = state;
        z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9;
        z = (z ^ (z >> 27)) * 0x94D049BB133111EB;
        z ^= z >> 31;
        return (int)(z % (ulong)bound);
    }
}
