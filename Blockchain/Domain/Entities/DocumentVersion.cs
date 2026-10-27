using Blockchain.Domain.Enums;

namespace Blockchain.Domain.Entities;

public class DocumentVersion
{
    public Guid Id { get; set; }

    public Guid DocumentId { get; set; }

    public Document Document { get; set; } = null!;

    public int VersionNumber { get; set; }

    public int? PreviousVersionNumber { get; set; }

    public string Sha256Hash { get; set; } = string.Empty;

    public string StorageReference { get; set; } = string.Empty;

    public string OriginalFileName { get; set; } = string.Empty;

    public long FileSizeBytes { get; set; }

    public DocumentVersionStatus Status { get; set; } = DocumentVersionStatus.PendingBlockchainRegistration;

    public DateTimeOffset CreatedAt { get; set; }

    public DateTimeOffset UpdatedAt { get; set; }

    public ICollection<ApprovalRequest> ApprovalRequests { get; set; } = new List<ApprovalRequest>();
}
