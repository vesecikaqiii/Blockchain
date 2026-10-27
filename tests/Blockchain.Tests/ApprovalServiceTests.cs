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
    public async Task SubmitDecision_ApprovesWhenBothApproversApprove()
    {
        await using var db = CreateDbContext();
        var (document, version) = await SeedDocumentAsync(db);
        var service = CreateService(db, new FakeBlockchainService());

        var approval = await service.CreateApprovalRequestAsync(
            document.Id,
            version.VersionNumber,
            new CreateApprovalRequestDto { ApproverOne = ApproverOne, ApproverTwo = ApproverTwo },
            OwnerId);

        var afterFirst = await service.SubmitDecisionAsync(approval.Id, true, ApproverOne);
        Assert.Equal(ApprovalRequestStatus.Pending, afterFirst.Status);

        var afterSecond = await service.SubmitDecisionAsync(approval.Id, true, ApproverTwo);
        Assert.Equal(ApprovalRequestStatus.Approved, afterSecond.Status);
    }

    [Fact]
    public async Task SubmitDecision_RejectsWhenAnyApproverRejects()
    {
        await using var db = CreateDbContext();
        var (document, version) = await SeedDocumentAsync(db);
        var service = CreateService(db, new FakeBlockchainService());

        var approval = await service.CreateApprovalRequestAsync(
            document.Id,
            version.VersionNumber,
            new CreateApprovalRequestDto { ApproverOne = ApproverOne, ApproverTwo = ApproverTwo },
            OwnerId);

        await service.SubmitDecisionAsync(approval.Id, true, ApproverOne);
        var result = await service.SubmitDecisionAsync(approval.Id, false, ApproverTwo);

        Assert.Equal(ApprovalRequestStatus.Rejected, result.Status);
    }

    [Fact]
    public async Task SubmitDecision_BlocksUnauthorizedAndDuplicateVotes()
    {
        await using var db = CreateDbContext();
        var (document, version) = await SeedDocumentAsync(db);
        var service = CreateService(db, new FakeBlockchainService());

        var approval = await service.CreateApprovalRequestAsync(
            document.Id,
            version.VersionNumber,
            new CreateApprovalRequestDto { ApproverOne = ApproverOne, ApproverTwo = ApproverTwo },
            OwnerId);

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            service.SubmitDecisionAsync(approval.Id, true, "0x9999999999999999999999999999999999999999"));

        await service.SubmitDecisionAsync(approval.Id, true, ApproverOne);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.SubmitDecisionAsync(approval.Id, true, ApproverOne));
    }

    [Fact]
    public async Task SubmitDecision_FailsWhenBlockchainTransactionFails()
    {
        await using var db = CreateDbContext();
        var (document, version) = await SeedDocumentAsync(db);
        var blockchain = new FakeBlockchainService();
        var service = CreateService(db, blockchain);

        var approval = await service.CreateApprovalRequestAsync(
            document.Id,
            version.VersionNumber,
            new CreateApprovalRequestDto { ApproverOne = ApproverOne, ApproverTwo = ApproverTwo },
            OwnerId);

        blockchain.FailTransactions = true;

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.SubmitDecisionAsync(approval.Id, true, ApproverOne));

        var persisted = await service.GetApprovalAsync(approval.Id);
        Assert.NotNull(persisted);
        Assert.Equal(ApprovalRequestStatus.Pending, persisted!.Status);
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
