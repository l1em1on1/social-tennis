namespace SocialTennis.Api.Domain;

/// <summary>A row of an upload's spreadsheet that wasn't read, and why: shown to the Admin, never counted.</summary>
public class PastResultRefusal
{
    public Guid UploadId { get; set; }

    public PastResultSheet Sheet { get; set; }

    public int Row { get; set; }

    public PastResultRefusalReason Reason { get; set; }
}
