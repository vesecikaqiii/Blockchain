using System.Numerics;
using Blockchain.Application.Abstractions;
using Blockchain.Configuration;
using Microsoft.Extensions.Options;
using Nethereum.Contracts;
using Nethereum.Hex.HexConvertors.Extensions;
using Nethereum.Web3;
using Nethereum.Web3.Accounts;

namespace Blockchain.Infrastructure.Blockchain;

public class NethereumBlockchainService : IBlockchainService
{
    private readonly BlockchainOptions _options;
    private readonly ILogger<NethereumBlockchainService> _logger;
    private readonly Web3 _web3;

    public NethereumBlockchainService(IOptions<BlockchainOptions> options, ILogger<NethereumBlockchainService> logger)
    {
        _options = options.Value;
        _logger = logger;

        if (string.IsNullOrWhiteSpace(_options.RpcUrl))
        {
            throw new InvalidOperationException("Blockchain RPC URL is not configured.");
        }

        _web3 = string.IsNullOrWhiteSpace(_options.RelayerPrivateKey)
            ? new Web3(_options.RpcUrl)
            : new Web3(new Account(_options.RelayerPrivateKey, _options.ChainId), _options.RpcUrl);
    }

    public Task<BlockchainTransactionResult> RegisterDocumentAsync(string externalDocumentId, string sha256Hash, CancellationToken cancellationToken = default)
    {
        var message = new RegisterDocumentFunction
        {
            DocumentId = ToBytes32(externalDocumentId),
            HashValue = ToBytes32(sha256Hash)
        };

        return SendAsync<RegisterDocumentFunction>(_options.DocumentRegistryContractAddress, message, cancellationToken);
    }

    public Task<BlockchainTransactionResult> RegisterVersionAsync(string externalDocumentId, string sha256Hash, CancellationToken cancellationToken = default)
    {
        var message = new RegisterVersionFunction
        {
            DocumentId = ToBytes32(externalDocumentId),
            HashValue = ToBytes32(sha256Hash)
        };

        return SendAsync<RegisterVersionFunction>(_options.DocumentRegistryContractAddress, message, cancellationToken);
    }

    public Task<BlockchainTransactionResult> RevokeLatestVersionAsync(string externalDocumentId, CancellationToken cancellationToken = default)
    {
        var message = new RevokeLatestVersionFunction
        {
            DocumentId = ToBytes32(externalDocumentId)
        };

        return SendAsync<RevokeLatestVersionFunction>(_options.DocumentRegistryContractAddress, message, cancellationToken);
    }

    public async Task<(BlockchainTransactionResult Result, long? ApprovalId)> CreateApprovalRequestAsync(
        string externalDocumentId,
        int versionNumber,
        string approverOne,
        string approverTwo,
        CancellationToken cancellationToken = default)
    {
        var message = new CreateApprovalRequestFunction
        {
            DocumentId = ToBytes32(externalDocumentId),
            VersionNumber = versionNumber,
            ApproverOne = approverOne,
            ApproverTwo = approverTwo
        };

        try
        {
            var handler = _web3.Eth.GetContractTransactionHandler<CreateApprovalRequestFunction>();
            var receipt = await handler.SendRequestAndWaitForReceiptAsync(_options.ApprovalWorkflowContractAddress, message);

            if (receipt.Status.Value != 1)
            {
                return (new BlockchainTransactionResult(receipt.TransactionHash, false, "Transaction reverted."), null);
            }

            var createdEvent = receipt.DecodeAllEvents<ApprovalRequestCreatedEventDto>().FirstOrDefault();
            var approvalId = createdEvent is null ? (long?)null : (long)createdEvent.Event.ApprovalId;

            return (new BlockchainTransactionResult(receipt.TransactionHash, true), approvalId);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed to create approval request on-chain.");
            return (new BlockchainTransactionResult(string.Empty, false, ex.Message), null);
        }
    }

    public async Task<OnChainDecisionEvidence?> GetDecisionEvidenceAsync(string transactionHash, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(transactionHash))
        {
            return null;
        }

        if (string.IsNullOrWhiteSpace(_options.ApprovalWorkflowContractAddress))
        {
            _logger.LogError("Approval workflow contract address is not configured; cannot verify decision transactions.");
            return null;
        }

        try
        {
            var receipt = await _web3.Eth.Transactions.GetTransactionReceipt.SendRequestAsync(transactionHash);
            if (receipt is null)
            {
                _logger.LogWarning("Transaction {TransactionHash} has no receipt yet.", transactionHash);
                return null;
            }

            if (receipt.Status is null || receipt.Status.Value != 1)
            {
                _logger.LogWarning("Transaction {TransactionHash} did not succeed on chain.", transactionHash);
                return null;
            }

            if (!string.Equals(receipt.To, _options.ApprovalWorkflowContractAddress, StringComparison.OrdinalIgnoreCase))
            {
                _logger.LogWarning(
                    "Transaction {TransactionHash} targets {Target} instead of the approval workflow contract.",
                    transactionHash,
                    receipt.To);
                return null;
            }

            var decisionEvent = receipt
                .DecodeAllEvents<ApprovalDecisionSubmittedEventDto>()
                .Select(log => log.Event)
                .FirstOrDefault();

            if (decisionEvent is null)
            {
                _logger.LogWarning("Transaction {TransactionHash} did not emit an approval decision event.", transactionHash);
                return null;
            }

            var transaction = await _web3.Eth.Transactions.GetTransactionByHash.SendRequestAsync(transactionHash);
            var sender = transaction?.From ?? receipt.From;

            if (!string.Equals(sender, decisionEvent.Approver, StringComparison.OrdinalIgnoreCase))
            {
                _logger.LogWarning(
                    "Transaction {TransactionHash} sender {Sender} does not match the event approver {Approver}.",
                    transactionHash,
                    sender,
                    decisionEvent.Approver);
                return null;
            }

            return new OnChainDecisionEvidence(
                transactionHash,
                receipt.To,
                sender,
                (long)decisionEvent.ApprovalId,
                decisionEvent.Approver,
                decisionEvent.Approved,
                DateTimeOffset.FromUnixTimeSeconds((long)decisionEvent.Timestamp));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unable to verify approval decision transaction {TransactionHash}.", transactionHash);
            return null;
        }
    }

    public async Task<OnChainVersionInfo?> GetVersionAsync(string externalDocumentId, int versionNumber, CancellationToken cancellationToken = default)
    {
        try
        {
            var handler = _web3.Eth.GetContractQueryHandler<GetDocumentVersionFunction>();
            var output = await handler.QueryDeserializingToObjectAsync<GetDocumentVersionOutput>(
                new GetDocumentVersionFunction
                {
                    DocumentId = ToBytes32(externalDocumentId),
                    VersionNumber = versionNumber
                },
                _options.DocumentRegistryContractAddress);

            return new OnChainVersionInfo(
                output.HashValue.ToHex(true),
                DateTimeOffset.FromUnixTimeSeconds((long)output.Timestamp),
                (int)output.PreviousVersionNumber,
                output.Owner);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Unable to read version {VersionNumber} for document {DocumentId}.", versionNumber, externalDocumentId);
            return null;
        }
    }

    public async Task<OnChainApprovalInfo?> GetApprovalAsync(long approvalId, CancellationToken cancellationToken = default)
    {
        try
        {
            var handler = _web3.Eth.GetContractQueryHandler<GetApprovalRequestFunction>();
            var output = await handler.QueryDeserializingToObjectAsync<GetApprovalRequestOutput>(
                new GetApprovalRequestFunction { ApprovalId = approvalId },
                _options.ApprovalWorkflowContractAddress);

            return new OnChainApprovalInfo(
                output.DocumentId.ToHex(true),
                (int)output.VersionNumber,
                output.ApproverOne,
                output.ApproverTwo,
                output.Status);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Unable to read approval request {ApprovalId}.", approvalId);
            return null;
        }
    }

    public async Task<bool> VerifyHashAsync(string externalDocumentId, int versionNumber, string sha256Hash, CancellationToken cancellationToken = default)
    {
        var version = await GetVersionAsync(externalDocumentId, versionNumber, cancellationToken);
        if (version is null)
        {
            return false;
        }

        return string.Equals(version.Hash, Normalize(sha256Hash), StringComparison.OrdinalIgnoreCase);
    }

    private async Task<BlockchainTransactionResult> SendAsync<TFunction>(string contractAddress, TFunction message, CancellationToken cancellationToken)
        where TFunction : FunctionMessage, new()
    {
        if (string.IsNullOrWhiteSpace(contractAddress))
        {
            return new BlockchainTransactionResult(string.Empty, false, "Contract address is not configured.");
        }

        try
        {
            var handler = _web3.Eth.GetContractTransactionHandler<TFunction>();
            var receipt = await handler.SendRequestAndWaitForReceiptAsync(contractAddress, message);

            return receipt.Status.Value == 1
                ? new BlockchainTransactionResult(receipt.TransactionHash, true)
                : new BlockchainTransactionResult(receipt.TransactionHash, false, "Transaction reverted.");
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Blockchain transaction for {Function} failed.", typeof(TFunction).Name);
            return new BlockchainTransactionResult(string.Empty, false, ex.Message);
        }
    }

    private static byte[] ToBytes32(string value)
    {
        var normalized = Normalize(value);
        var bytes = normalized.HexToByteArray();

        if (bytes.Length != 32)
        {
            throw new InvalidOperationException("Value must be a 32-byte hex string.");
        }

        return bytes;
    }

    private static string Normalize(string value)
    {
        var trimmed = value.Trim().ToLowerInvariant();
        return trimmed.StartsWith("0x", StringComparison.Ordinal) ? trimmed : $"0x{trimmed}";
    }
}
