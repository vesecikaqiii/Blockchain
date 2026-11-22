using Blockchain.Application.Abstractions;
using Blockchain.Application.Dtos;
using Blockchain.Application.Services;
using Blockchain.Domain.Entities;
using Blockchain.Domain.Enums;
using Blockchain.Infrastructure.Data;
using Blockchain.Tests.Fakes;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;

namespace Blockchain.Tests;

public class ApprovalServiceTests
{
    private const string ApproverOne = "0x1111111111111111111111111111111111111111";
    private const string ApproverTwo = "0x2222222222222222222222222222222222222222";
    private const string OwnerId = "owner-1";

    private static DocumentNotarizationDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<DocumentNotarizationDbContext>()
            .UseInMemoryDatabase($"approval-tests-{Guid.NewGuid()}")
            .Options;

        return new DocumentNotarizationDbContext(options);
    }

    private static async Task<(Document Document, DocumentVersion Version)> SeedDocumentAsync(DocumentNotarizationDbContext db)
    {
        var now = DateTimeOffset.UtcNow;
        var document = new Document
        {
            Id = Guid.NewGuid(),
            ExternalDocumentId = $"0x{new string('a', 64)}",
            Title = "Document A",
            OwnerId = OwnerId,
            OwnerWalletAddress = "0x3333333333333333333333333333333333333333",
            CreatedAt = now,
            UpdatedAt = now
        };

        var version = new DocumentVersion
        {
            Id = Guid.NewGuid(),
            DocumentId = document.Id,
            VersionNumber = 1,
            Sha256Hash = $"0x{new string('b', 64)}",
            StorageReference = "file.pdf",
            OriginalFileName = "file.pdf",
            FileSizeBytes = 10,
            Status = DocumentVersionStatus.RegisteredOnChain,
            CreatedAt = now,
            UpdatedAt = now
        };

        db.Documents.Add(document);
        db.DocumentVersions.Add(version);
        await db.SaveChangesAsync();

        return (document, version);
    }

    private static ApprovalService CreateService(DocumentNotarizationDbContext db, FakeBlockchainService blockchain)
    {
        return new ApprovalService(db, blockchain, NullLogger<ApprovalService>.Instance);
    }

    [Fact]
    public async Task CreateApprovalRequest_RejectsIdenticalApprovers()
    {
        await using var db = CreateDbContext();
        var (document, version) = await SeedDocumentAsync(db);
        var service = CreateService(db, new FakeBlockchainService());

        var request = new CreateApprovalRequestDto { ApproverOne = ApproverOne, ApproverTwo = ApproverOne };

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.CreateApprovalRequestAsync(document.Id, version.VersionNumber, request, OwnerId));
    }

    [Fact]
    public async Task CreateApprovalRequest_RejectsNonOwner()
    {
        await using var db = CreateDbContext();
        var (document, version) = await SeedDocumentAsync(db);
        var service = CreateService(db, new FakeBlockchainService());

        var request = new CreateApprovalRequestDto { ApproverOne = ApproverOne, ApproverTwo = ApproverTwo };

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            service.CreateApprovalRequestAsync(document.Id, version.VersionNumber, request, "other-user"));
    }

    [Fact]
    public async Task ConfirmDecision_ApprovesWhenBothApproversApprove()
    {
        await using var db = CreateDbContext();
        var (document, version) = await SeedDocumentAsync(db);
        var blockchain = new FakeBlockchainService();
        var service = CreateService(db, blockchain);

        var approval = await CreateApprovalAsync(service, document.Id, version.VersionNumber);
        var onChainId = await GetOnChainIdAsync(db, approval.Id);

        var firstHash = blockchain.AddDecisionEvidence(onChainId, ApproverOne, approved: true);
        var afterFirst = await service.ConfirmDecisionAsync(approval.Id, firstHash);
        Assert.Equal(ApprovalRequestStatus.Pending, afterFirst.Status);

        var secondHash = blockchain.AddDecisionEvidence(onChainId, ApproverTwo, approved: true);
        var afterSecond = await service.ConfirmDecisionAsync(approval.Id, secondHash);
        Assert.Equal(ApprovalRequestStatus.Approved, afterSecond.Status);
    }

    [Fact]
    public async Task ConfirmDecision_RejectsWhenAnyApproverRejects()
    {
        await using var db = CreateDbContext();
        var (document, version) = await SeedDocumentAsync(db);
        var blockchain = new FakeBlockchainService();
        var service = CreateService(db, blockchain);

        var approval = await CreateApprovalAsync(service, document.Id, version.VersionNumber);
        var onChainId = await GetOnChainIdAsync(db, approval.Id);

        await service.ConfirmDecisionAsync(
            approval.Id,
            blockchain.AddDecisionEvidence(onChainId, ApproverOne, approved: true));

        var result = await service.ConfirmDecisionAsync(
            approval.Id,
            blockchain.AddDecisionEvidence(onChainId, ApproverTwo, approved: false));

        Assert.Equal(ApprovalRequestStatus.Rejected, result.Status);
    }

    [Fact]
    public async Task ConfirmDecision_RejectsTransactionFromUnassignedAddress()
    {
        await using var db = CreateDbContext();
        var (document, version) = await SeedDocumentAsync(db);
        var blockchain = new FakeBlockchainService();
        var service = CreateService(db, blockchain);

        var approval = await CreateApprovalAsync(service, document.Id, version.VersionNumber);
        var onChainId = await GetOnChainIdAsync(db, approval.Id);

        var hash = blockchain.AddDecisionEvidence(onChainId, "0x9999999999999999999999999999999999999999", approved: true);

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            service.ConfirmDecisionAsync(approval.Id, hash));
    }

    [Fact]
    public async Task ConfirmDecision_BlocksDuplicateVoteWithDifferentTransaction()
    {
        await using var db = CreateDbContext();
        var (document, version) = await SeedDocumentAsync(db);
        var blockchain = new FakeBlockchainService();
        var service = CreateService(db, blockchain);

        var approval = await CreateApprovalAsync(service, document.Id, version.VersionNumber);
        var onChainId = await GetOnChainIdAsync(db, approval.Id);

        await service.ConfirmDecisionAsync(
            approval.Id,
            blockchain.AddDecisionEvidence(onChainId, ApproverOne, approved: true));

        var secondHash = blockchain.AddDecisionEvidence(onChainId, ApproverOne, approved: false);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.ConfirmDecisionAsync(approval.Id, secondHash));
    }

    [Fact]
    public async Task ConfirmDecision_IsIdempotentForTheSameTransactionHash()
    {
        await using var db = CreateDbContext();
        var (document, version) = await SeedDocumentAsync(db);
        var blockchain = new FakeBlockchainService();
        var service = CreateService(db, blockchain);

        var approval = await CreateApprovalAsync(service, document.Id, version.VersionNumber);
        var onChainId = await GetOnChainIdAsync(db, approval.Id);
        var hash = blockchain.AddDecisionEvidence(onChainId, ApproverOne, approved: true);

        var first = await service.ConfirmDecisionAsync(approval.Id, hash);
        var retry = await service.ConfirmDecisionAsync(approval.Id, hash);

        Assert.Equal(ApprovalRequestStatus.Pending, retry.Status);
        var decision = Assert.Single(retry.Decisions, d => d.ApproverWalletAddress == ApproverOne);
        Assert.Equal(ApprovalDecisionStatus.Approved, decision.Status);
        Assert.Equal(hash, decision.TransactionHash);
        Assert.Equal(first.Decisions.Count, retry.Decisions.Count);
    }

    [Fact]
    public async Task ConfirmDecision_RejectsUnverifiableTransaction()
    {
        await using var db = CreateDbContext();
        var (document, version) = await SeedDocumentAsync(db);
        var blockchain = new FakeBlockchainService();
        var service = CreateService(db, blockchain);

        var approval = await CreateApprovalAsync(service, document.Id, version.VersionNumber);

        // No evidence registered: unknown hash, reverted transaction or wrong contract.
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.ConfirmDecisionAsync(approval.Id, $"0x{new string('c', 64)}"));

        var persisted = await service.GetApprovalAsync(approval.Id);
        Assert.NotNull(persisted);
        Assert.Equal(ApprovalRequestStatus.Pending, persisted!.Status);
    }

    [Fact]
    public async Task ConfirmDecision_RejectsTransactionForAnotherApprovalRequest()
    {
        await using var db = CreateDbContext();
        var (document, version) = await SeedDocumentAsync(db);
        var blockchain = new FakeBlockchainService();
        var service = CreateService(db, blockchain);

        var approval = await CreateApprovalAsync(service, document.Id, version.VersionNumber);
        var onChainId = await GetOnChainIdAsync(db, approval.Id);

        var hash = blockchain.AddDecisionEvidence(onChainId + 99, ApproverOne, approved: true);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.ConfirmDecisionAsync(approval.Id, hash));
    }

    [Fact]
    public async Task ConfirmDecision_RejectsHashAlreadyUsedForAnotherDecision()
    {
        await using var db = CreateDbContext();
        var (document, version) = await SeedDocumentAsync(db);
        var blockchain = new FakeBlockchainService();
        var service = CreateService(db, blockchain);

        var approval = await CreateApprovalAsync(service, document.Id, version.VersionNumber);
        var onChainId = await GetOnChainIdAsync(db, approval.Id);

        var hash = blockchain.AddDecisionEvidence(onChainId, ApproverOne, approved: true);
        await service.ConfirmDecisionAsync(approval.Id, hash);

        // The same hash now claims to carry the second approver's decision.
        blockchain.AddDecisionEvidence(onChainId, ApproverTwo, approved: true, transactionHash: hash);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.ConfirmDecisionAsync(approval.Id, hash));
    }

    [Fact]
    public async Task ConfirmDecision_RejectsVersionMismatchAgainstChain()
    {
        await using var db = CreateDbContext();
        var (document, version) = await SeedDocumentAsync(db);
        var blockchain = new FakeBlockchainService();
        var service = CreateService(db, blockchain);

        var approval = await CreateApprovalAsync(service, document.Id, version.VersionNumber);
        var onChainId = await GetOnChainIdAsync(db, approval.Id);

        blockchain.OnChainApprovals[onChainId] = new OnChainApprovalInfo(
            document.ExternalDocumentId,
            version.VersionNumber + 1,
            ApproverOne,
            ApproverTwo,
            0);

        var hash = blockchain.AddDecisionEvidence(onChainId, ApproverOne, approved: true);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.ConfirmDecisionAsync(approval.Id, hash));
    }

    private static Task<ApprovalRequestDto> CreateApprovalAsync(ApprovalService service, Guid documentId, int versionNumber)
    {
        return service.CreateApprovalRequestAsync(
            documentId,
            versionNumber,
            new CreateApprovalRequestDto { ApproverOne = ApproverOne, ApproverTwo = ApproverTwo },
            OwnerId);
    }

    private static async Task<long> GetOnChainIdAsync(DocumentNotarizationDbContext db, Guid approvalId)
    {
        var request = await db.ApprovalRequests.AsNoTracking().FirstAsync(a => a.Id == approvalId);
        return request.OnChainApprovalId!.Value;
    }

    [Fact]
    public async Task CreateApprovalRequest_RequiresOnChainRegisteredVersion()
    {
        await using var db = CreateDbContext();
        var (document, version) = await SeedDocumentAsync(db);
        version.Status = DocumentVersionStatus.PendingBlockchainRegistration;
        await db.SaveChangesAsync();

        var service = CreateService(db, new FakeBlockchainService());

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.CreateApprovalRequestAsync(
                document.Id,
                version.VersionNumber,
                new CreateApprovalRequestDto { ApproverOne = ApproverOne, ApproverTwo = ApproverTwo },
                OwnerId));
    }
}
