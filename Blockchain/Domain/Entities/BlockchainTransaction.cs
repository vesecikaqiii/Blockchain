using Blockchain.Domain.Enums;

namespace Blockchain.Domain.Entities;

public class BlockchainTransaction
{
    public Guid Id { get; set; }

    public string TransactionHash { get; set; } = string.Empty;

    public string ContractAddress { get; set; } = string.Empty;

    public long ChainId { get; set; }

    public string Operation { get; set; } = string.Empty;

    public BlockchainTransactionStatus Status { get; set; } = BlockchainTransactionStatus.Pending;

    public Guid? DocumentId { get; set; }

    public Guid? DocumentVersionId { get; set; }

    public Guid? ApprovalRequestId { get; set; }

    public string? FailureReason { get; set; }

    public DateTimeOffset CreatedAt { get; set; }

    public DateTimeOffset UpdatedAt { get; set; }
}
