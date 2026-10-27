using Blockchain.Domain.Enums;

namespace Blockchain.Domain.Entities;

public class ApprovalDecision
{
    public Guid Id { get; set; }

    public Guid ApprovalRequestId { get; set; }

    public ApprovalRequest ApprovalRequest { get; set; } = null!;

    public string ApproverWalletAddress { get; set; } = string.Empty;

    public ApprovalDecisionStatus Status { get; set; } = ApprovalDecisionStatus.Pending;

    public DateTimeOffset? DecidedAt { get; set; }

    public string? TransactionHash { get; set; }

    public DateTimeOffset CreatedAt { get; set; }

    public DateTimeOffset UpdatedAt { get; set; }
}
