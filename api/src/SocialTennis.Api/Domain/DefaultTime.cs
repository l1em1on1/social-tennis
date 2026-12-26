namespace SocialTennis.Api.Domain;

/// <summary>Any time with neither end. It never makes a day free (CONTEXT.md, Default times).</summary>
public class DefaultTime
{
    public Guid PlayerId { get; set; }

    public Player Player { get; set; } = null!;

    public Weekday Weekday { get; set; }

    public TimeOnly? From { get; set; }

    public TimeOnly? To { get; set; }
}
