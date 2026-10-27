using Blockchain.Domain.Enums;

namespace Blockchain.Domain.Entities;

public class ApprovalRequest
{
    public Guid Id { get; set; }

    public long? OnChainApprovalId { get; set; }

    public Guid DocumentId { get; set; }

    public Document Document { get; set; } = null!;

    public Guid DocumentVersionId { get; set; }

    public DocumentVersion DocumentVersion { get; set; } = null!;

    public int VersionNumber { get; set; }

    public string RequestedByUserId { get; set; } = string.Empty;

    public ApprovalRequestStatus Status { get; set; } = ApprovalRequestStatus.Pending;

    public DateTimeOffset CreatedAt { get; set; }

    public DateTimeOffset UpdatedAt { get; set; }

    public ICollection<ApprovalDecision> Decisions { get; set; } = new List<ApprovalDecision>();
}
