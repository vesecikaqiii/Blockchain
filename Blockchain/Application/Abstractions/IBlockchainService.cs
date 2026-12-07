namespace Blockchain.Application.Abstractions;

public record BlockchainTransactionResult(string TransactionHash, bool Succeeded, string? FailureReason = null);

public record OnChainVersionInfo(string Hash, DateTimeOffset Timestamp, int PreviousVersionNumber, string Owner);

public record OnChainApprovalInfo(string DocumentId, int VersionNumber, string ApproverOne, string ApproverTwo, int Status);

/// <summary>
/// Independently verified evidence about an approval decision transaction that was signed
/// and submitted by the approver's own wallet (for example through MetaMask).
/// </summary>
public record OnChainDecisionEvidence(
    string TransactionHash,
    string ContractAddress,
    string SenderAddress,
    long ApprovalId,
    string ApproverAddress,
    bool Approved,
    DateTimeOffset Timestamp);

public interface IBlockchainService
{
    Task<BlockchainTransactionResult> RegisterDocumentAsync(string externalDocumentId, string sha256Hash, CancellationToken cancellationToken = default);

    Task<BlockchainTransactionResult> RegisterVersionAsync(string externalDocumentId, string sha256Hash, CancellationToken cancellationToken = default);

    Task<BlockchainTransactionResult> RevokeLatestVersionAsync(string externalDocumentId, CancellationToken cancellationToken = default);

    Task<(BlockchainTransactionResult Result, long? ApprovalId)> CreateApprovalRequestAsync(
        string externalDocumentId,
        int versionNumber,
        string approverOne,
        string approverTwo,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Reads and validates an approval decision transaction from the configured chain.
    /// Returns <c>null</c> when the transaction is unknown, failed, does not target the
    /// configured approval contract, or does not contain an approval decision event.
    /// </summary>
    Task<OnChainDecisionEvidence?> GetDecisionEvidenceAsync(string transactionHash, CancellationToken cancellationToken = default);

    Task<OnChainVersionInfo?> GetVersionAsync(string externalDocumentId, int versionNumber, CancellationToken cancellationToken = default);

    Task<OnChainApprovalInfo?> GetApprovalAsync(long approvalId, CancellationToken cancellationToken = default);

    Task<bool> VerifyHashAsync(string externalDocumentId, int versionNumber, string sha256Hash, CancellationToken cancellationToken = default);
}
