namespace Blockchain.Application.Abstractions;

public record BlockchainTransactionResult(string TransactionHash, bool Succeeded, string? FailureReason = null);

public record OnChainVersionInfo(string Hash, DateTimeOffset Timestamp, int PreviousVersionNumber, string Owner);

public record OnChainApprovalInfo(string DocumentId, int VersionNumber, string ApproverOne, string ApproverTwo, int Status);

public interface IBlockchainService
{
    Task<BlockchainTransactionResult> RegisterDocumentAsync(string externalDocumentId, string sha256Hash, CancellationToken cancellationToken = default);

    Task<BlockchainTransactionResult> RegisterVersionAsync(string externalDocumentId, string sha256Hash, CancellationToken cancellationToken = default);

    Task<(BlockchainTransactionResult Result, long? ApprovalId)> CreateApprovalRequestAsync(
        string externalDocumentId,
        int versionNumber,
        string approverOne,
        string approverTwo,
        CancellationToken cancellationToken = default);

    Task<BlockchainTransactionResult> SubmitDecisionAsync(long approvalId, bool approved, CancellationToken cancellationToken = default);

    Task<OnChainVersionInfo?> GetVersionAsync(string externalDocumentId, int versionNumber, CancellationToken cancellationToken = default);

    Task<OnChainApprovalInfo?> GetApprovalAsync(long approvalId, CancellationToken cancellationToken = default);

    Task<bool> VerifyHashAsync(string externalDocumentId, int versionNumber, string sha256Hash, CancellationToken cancellationToken = default);
}
