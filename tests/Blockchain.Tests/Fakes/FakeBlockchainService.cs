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

    public Task<BlockchainTransactionResult> SubmitDecisionAsync(long approvalId, bool approved, CancellationToken cancellationToken = default)
    {
        return Task.FromResult(FailTransactions
            ? new BlockchainTransactionResult(string.Empty, false, "simulated failure")
            : new BlockchainTransactionResult(NewTxHash(), true));
    }

    public Task<OnChainVersionInfo?> GetVersionAsync(string externalDocumentId, int versionNumber, CancellationToken cancellationToken = default)
    {
        RegisteredHashes.TryGetValue($"{externalDocumentId}:{versionNumber}", out var hash);
        return Task.FromResult(hash is null
            ? null
            : new OnChainVersionInfo(hash, DateTimeOffset.UtcNow, versionNumber - 1, "0x0000000000000000000000000000000000000001"));
    }

    public Task<OnChainApprovalInfo?> GetApprovalAsync(long approvalId, CancellationToken cancellationToken = default)
    {
        return Task.FromResult<OnChainApprovalInfo?>(null);
    }

    public Task<bool> VerifyHashAsync(string externalDocumentId, int versionNumber, string sha256Hash, CancellationToken cancellationToken = default)
    {
        RegisteredHashes.TryGetValue($"{externalDocumentId}:{versionNumber}", out var hash);
        return Task.FromResult(string.Equals(hash, sha256Hash, StringComparison.OrdinalIgnoreCase));
    }

    private static string NewTxHash() => $"0x{Guid.NewGuid():N}{Guid.NewGuid():N}";
}
