using Blockchain.Application.Abstractions;
using Blockchain.Application.Dtos;
using Blockchain.Application.Mapping;
using Blockchain.Domain.Entities;
using Blockchain.Domain.Enums;
using Blockchain.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Blockchain.Application.Services;

public class ApprovalService(
    DocumentNotarizationDbContext dbContext,
    IBlockchainService blockchainService,
    ILogger<ApprovalService> logger) : IApprovalService
{
    public async Task<ApprovalRequestDto> CreateApprovalRequestAsync(
        Guid documentId,
        int versionNumber,
        CreateApprovalRequestDto request,
        string userId,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);

        if (string.Equals(request.ApproverOne, request.ApproverTwo, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("Approver addresses must be distinct.");
        }

        var document = await dbContext.Documents
            .FirstOrDefaultAsync(d => d.Id == documentId, cancellationToken)
            ?? throw new KeyNotFoundException("Document not found.");

        if (!string.Equals(document.OwnerId, userId, StringComparison.Ordinal))
        {
            throw new UnauthorizedAccessException("Only the document owner can create approval requests.");
        }

        var version = await dbContext.DocumentVersions
            .FirstOrDefaultAsync(v => v.DocumentId == documentId && v.VersionNumber == versionNumber, cancellationToken)
            ?? throw new KeyNotFoundException("Document version not found.");

        if (version.Status != DocumentVersionStatus.RegisteredOnChain)
        {
            throw new InvalidOperationException("Document version is not confirmed on the blockchain yet.");
        }

        var now = DateTimeOffset.UtcNow;
        var approvalRequest = new ApprovalRequest
        {
            Id = Guid.NewGuid(),
            DocumentId = document.Id,
            DocumentVersionId = version.Id,
            VersionNumber = version.VersionNumber,
            RequestedByUserId = userId,
            Status = ApprovalRequestStatus.Pending,
            CreatedAt = now,
            UpdatedAt = now,
            Decisions =
            [
                CreatePendingDecision(request.ApproverOne, now),
                CreatePendingDecision(request.ApproverTwo, now)
            ]
        };

        dbContext.ApprovalRequests.Add(approvalRequest);
        await dbContext.SaveChangesAsync(cancellationToken);

        var (result, approvalId) = await blockchainService.CreateApprovalRequestAsync(
            document.ExternalDocumentId,
            version.VersionNumber,
            request.ApproverOne,
            request.ApproverTwo,
            cancellationToken);

        if (result.Succeeded)
        {
            approvalRequest.OnChainApprovalId = approvalId;
        }
        else
        {
            logger.LogError("On-chain approval request creation failed: {Reason}", result.FailureReason);
        }

        approvalRequest.UpdatedAt = DateTimeOffset.UtcNow;
        RecordTransaction(result, "CreateApprovalRequest", document.Id, version.Id, approvalRequest.Id);
        await dbContext.SaveChangesAsync(cancellationToken);

        return approvalRequest.ToDto();
    }

    public async Task<ApprovalRequestDto> SubmitDecisionAsync(
        Guid approvalId,
        bool approved,
        string approverWalletAddress,
        CancellationToken cancellationToken = default)
    {
        var approvalRequest = await dbContext.ApprovalRequests
            .Include(a => a.Decisions)
            .FirstOrDefaultAsync(a => a.Id == approvalId, cancellationToken)
            ?? throw new KeyNotFoundException("Approval request not found.");

        if (approvalRequest.Status != ApprovalRequestStatus.Pending)
        {
            throw new InvalidOperationException("Approval request has already been finalized.");
        }

        var decision = approvalRequest.Decisions
            .FirstOrDefault(d => string.Equals(d.ApproverWalletAddress, approverWalletAddress, StringComparison.OrdinalIgnoreCase))
            ?? throw new UnauthorizedAccessException("Caller is not an assigned approver for this request.");

        if (decision.Status != ApprovalDecisionStatus.Pending)
        {
            throw new InvalidOperationException("Approver has already submitted a decision.");
        }

        if (approvalRequest.OnChainApprovalId is null)
        {
            throw new InvalidOperationException("Approval request is not registered on the blockchain.");
        }

        var result = await blockchainService.SubmitDecisionAsync(approvalRequest.OnChainApprovalId.Value, approved, cancellationToken);
        if (!result.Succeeded)
        {
            RecordTransaction(result, "SubmitDecision", approvalRequest.DocumentId, approvalRequest.DocumentVersionId, approvalRequest.Id);
            await dbContext.SaveChangesAsync(cancellationToken);
            throw new InvalidOperationException($"Blockchain decision submission failed: {result.FailureReason}");
        }

        var now = DateTimeOffset.UtcNow;
        decision.Status = approved ? ApprovalDecisionStatus.Approved : ApprovalDecisionStatus.Rejected;
        decision.DecidedAt = now;
        decision.TransactionHash = result.TransactionHash;
        decision.UpdatedAt = now;

        approvalRequest.Status = CalculateStatus(approvalRequest.Decisions);
        approvalRequest.UpdatedAt = now;

        RecordTransaction(result, "SubmitDecision", approvalRequest.DocumentId, approvalRequest.DocumentVersionId, approvalRequest.Id);
        await dbContext.SaveChangesAsync(cancellationToken);

        return approvalRequest.ToDto();
    }

    public async Task<ApprovalRequestDto?> GetApprovalAsync(Guid approvalId, CancellationToken cancellationToken = default)
    {
        var approvalRequest = await dbContext.ApprovalRequests
            .Include(a => a.Decisions)
            .AsNoTracking()
            .FirstOrDefaultAsync(a => a.Id == approvalId, cancellationToken);

        return approvalRequest?.ToDto();
    }

    public async Task<IReadOnlyList<ApprovalRequestDto>> GetApprovalsForDocumentAsync(Guid documentId, CancellationToken cancellationToken = default)
    {
        var approvals = await dbContext.ApprovalRequests
            .Include(a => a.Decisions)
            .AsNoTracking()
            .Where(a => a.DocumentId == documentId)
            .OrderBy(a => a.CreatedAt)
            .ToListAsync(cancellationToken);

        return approvals.Select(a => a.ToDto()).ToList();
    }

    private static ApprovalDecision CreatePendingDecision(string walletAddress, DateTimeOffset now)
    {
        return new ApprovalDecision
        {
            Id = Guid.NewGuid(),
            ApproverWalletAddress = walletAddress.ToLowerInvariant(),
            Status = ApprovalDecisionStatus.Pending,
            CreatedAt = now,
            UpdatedAt = now
        };
    }

    private static ApprovalRequestStatus CalculateStatus(ICollection<ApprovalDecision> decisions)
    {
        if (decisions.Any(d => d.Status == ApprovalDecisionStatus.Rejected))
        {
            return ApprovalRequestStatus.Rejected;
        }

        return decisions.All(d => d.Status == ApprovalDecisionStatus.Approved)
            ? ApprovalRequestStatus.Approved
            : ApprovalRequestStatus.Pending;
    }

    private void RecordTransaction(
        BlockchainTransactionResult result,
        string operation,
        Guid documentId,
        Guid documentVersionId,
        Guid approvalRequestId)
    {
        if (string.IsNullOrWhiteSpace(result.TransactionHash))
        {
            return;
        }

        dbContext.BlockchainTransactions.Add(new BlockchainTransaction
        {
            Id = Guid.NewGuid(),
            TransactionHash = result.TransactionHash,
            ContractAddress = string.Empty,
            ChainId = 0,
            Operation = operation,
            Status = result.Succeeded ? BlockchainTransactionStatus.Confirmed : BlockchainTransactionStatus.Failed,
            DocumentId = documentId,
            DocumentVersionId = documentVersionId,
            ApprovalRequestId = approvalRequestId,
            FailureReason = result.FailureReason,
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        });
    }
}
