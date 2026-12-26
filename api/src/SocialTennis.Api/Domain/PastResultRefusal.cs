namespace SocialTennis.Api.Domain;

/// <summary>Shown to the Admin, never counted.</summary>
public class PastResultRefusal
{
    public Guid UploadId { get; set; }

    public PastResultSheet Sheet { get; set; }

    public int Row { get; set; }

    public PastResultRefusalReason Reason { get; set; }
}
