namespace SocialTennis.Api.Domain;

public record StageLength(int Count, StageLengthUnit Unit)
{
    public const int MinCount = 1;

    public const int MaxCount = 12;
}
