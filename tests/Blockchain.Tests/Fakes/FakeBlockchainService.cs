using Blockchain.Application.Abstractions;

namespace Blockchain.Tests.Fakes;

public class FakeBlockchainService : IBlockchainService
{
    public bool FailTransactions { get; set; }

    public long NextApprovalId { get; set; } = 1;

    public Dictionary<string, string> RegisteredHashes { get; } = [];

    public Task<BlockchainTransactionResult> RegisterDocumentAsync(string externalDocumentId, string sha256Hash, CancellationToken cancellationToken = default)
    {
        if (FailTransactions)
        {
            return Task.FromResult(new BlockchainTransactionResult(string.Empty, false, "simulated failure"));
        }

        RegisteredHashes[$"{externalDocumentId}:1"] = sha256Hash;
        return Task.FromResult(new BlockchainTransactionResult(NewTxHash(), true));
    }

    public Task<BlockchainTransactionResult> RegisterVersionAsync(string externalDocumentId, string sha256Hash, CancellationToken cancellationToken = default)
    {
        if (FailTransactions)
        {
            return Task.FromResult(new BlockchainTransactionResult(string.Empty, false, "simulated failure"));
        }

        var nextVersion = RegisteredHashes.Keys.Count(k => k.StartsWith(externalDocumentId, StringComparison.Ordinal)) + 1;
        RegisteredHashes[$"{externalDocumentId}:{nextVersion}"] = sha256Hash;
        return Task.FromResult(new BlockchainTransactionResult(NewTxHash(), true));
    }

    public Task<BlockchainTransactionResult> RevokeLatestVersionAsync(string externalDocumentId, CancellationToken cancellationToken = default)
    {
        if (FailTransactions)
        {
            return Task.FromResult(new BlockchainTransactionResult(string.Empty, false, "simulated failure"));
        }

        var latestVersion = RegisteredHashes.Keys
            .Where(k => k.StartsWith(externalDocumentId + ":", StringComparison.Ordinal))
            .Select(k => k[(externalDocumentId.Length + 1)..])
            .Select(static n => int.TryParse(n, out var value) ? value : 0)
            .DefaultIfEmpty(0)
            .Max();

        if (latestVersion <= 0)
        {
            return Task.FromResult(new BlockchainTransactionResult(string.Empty, false, "version not found"));
        }

        RegisteredHashes.Remove($"{externalDocumentId}:{latestVersion}");
        return Task.FromResult(new BlockchainTransactionResult(NewTxHash(), true));
    }

    public Task<(BlockchainTransactionResult Result, long? ApprovalId)> CreateApprovalRequestAsync(
        string externalDocumentId,
        int versionNumber,
        string approverOne,
        string approverTwo,
        CancellationToken cancellationToken = default)
    {
        if (FailTransactions)
        {
            return Task.FromResult((new BlockchainTransactionResult(string.Empty, false, "simulated failure"), (long?)null));
        }

        return Task.FromResult((new BlockchainTransactionResult(NewTxHash(), true), (long?)NextApprovalId++));
    }

    public Task<OnChainDecisionEvidence?> GetDecisionEvidenceAsync(string transactionHash, CancellationToken cancellationToken = default)
    {
        DecisionEvidence.TryGetValue(transactionHash.ToLowerInvariant(), out var evidence);
        return Task.FromResult(evidence);
    }

    /// <summary>
    /// Verified decision transactions keyed by lowercase transaction hash. Hashes that are not
    /// present simulate an unknown, failed, reverted or wrong-contract transaction.
    /// </summary>
    public Dictionary<string, OnChainDecisionEvidence?> DecisionEvidence { get; } = [];

    public string AddDecisionEvidence(long approvalId, string approver, bool approved, string? transactionHash = null)
    {
        var hash = (transactionHash ?? NewTxHash()).ToLowerInvariant();
        DecisionEvidence[hash] = new OnChainDecisionEvidence(
            hash,
            ApprovalContractAddress,
            approver,
            approvalId,
            approver,
            approved,
            DateTimeOffset.UtcNow);

        return hash;
    }

    public const string ApprovalContractAddress = "0x00000000000000000000000000000000000000aa";

    public Task<OnChainVersionInfo?> GetVersionAsync(string externalDocumentId, int versionNumber, CancellationToken cancellationToken = default)
    {
        RegisteredHashes.TryGetValue($"{externalDocumentId}:{versionNumber}", out var hash);
        return Task.FromResult(hash is null
            ? null
            : new OnChainVersionInfo(hash, DateTimeOffset.UtcNow, versionNumber - 1, "0x0000000000000000000000000000000000000001"));
    }

    public Task<OnChainApprovalInfo?> GetApprovalAsync(long approvalId, CancellationToken cancellationToken = default)
    {
        OnChainApprovals.TryGetValue(approvalId, out var info);
        return Task.FromResult(info);
    }

    public Dictionary<long, OnChainApprovalInfo?> OnChainApprovals { get; } = [];

    public Task<bool> VerifyHashAsync(string externalDocumentId, int versionNumber, string sha256Hash, CancellationToken cancellationToken = default)
    {
        RegisteredHashes.TryGetValue($"{externalDocumentId}:{versionNumber}", out var hash);
        return Task.FromResult(string.Equals(hash, sha256Hash, StringComparison.OrdinalIgnoreCase));
    }

    private static string NewTxHash() => $"0x{Guid.NewGuid():N}{Guid.NewGuid():N}";
}
