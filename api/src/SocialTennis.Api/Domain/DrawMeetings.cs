namespace SocialTennis.Api.Domain;

/// <summary>How often each two names have played together, and against each other, so far.</summary>
internal sealed class DrawMeetings(int count)
{
    private readonly int[,] partners = new int[count, count];
    private readonly int[,] opponents = new int[count, count];

    public int Partnered(int a, int b) => partners[a, b];

    public int Opposed(int a, int b) => opponents[a, b];

    public void Record(int[] side1, int[] side2)
    {
        foreach (var side in new[] { side1, side2 })
        {
            if (side.Length == 2)
            {
                partners[side[0], side[1]]++;
                partners[side[1], side[0]]++;
            }
        }

        foreach (var a in side1)
        {
            foreach (var b in side2)
            {
                opponents[a, b]++;
                opponents[b, a]++;
            }
        }
    }
}
