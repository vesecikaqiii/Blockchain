using System.Text;
using Blockchain.Application.Services;
using Blockchain.Configuration;
using Blockchain.Domain.Enums;
using Blockchain.Infrastructure.Data;
using Blockchain.Infrastructure.Hashing;
using Blockchain.Infrastructure.Storage;
using Blockchain.Tests.Fakes;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace Blockchain.Tests;

public class DocumentServiceTests : IDisposable
{
    private readonly string _rootPath = Path.Combine(Path.GetTempPath(), $"notarization-tests-{Guid.NewGuid():N}");

    private sealed class TestHostEnvironment(string contentRoot) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = "Development";
        public string ApplicationName { get; set; } = "Tests";
        public string ContentRootPath { get; set; } = contentRoot;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    private static IFormFile CreateFile(string content, string fileName = "contract.pdf")
    {
        var bytes = Encoding.UTF8.GetBytes(content);
        var stream = new MemoryStream(bytes);
        return new FormFile(stream, 0, bytes.Length, "file", fileName)
        {
            Headers = new HeaderDictionary(),
            ContentType = "application/pdf"
        };
    }

    private DocumentService CreateService(DocumentNotarizationDbContext db, FakeBlockchainService blockchain)
    {
        var storageOptions = Options.Create(new FileStorageOptions
        {
            RootPath = _rootPath,
            MaxFileSizeBytes = 1024 * 1024,
            AllowedExtensions = [".pdf", ".txt"]
        });

        var storage = new LocalDocumentFileStorage(storageOptions, new TestHostEnvironment(_rootPath));

        return new DocumentService(db, new Sha256DocumentHashService(), storage, blockchain, NullLogger<DocumentService>.Instance);
    }

    private static DocumentNotarizationDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<DocumentNotarizationDbContext>()
            .UseInMemoryDatabase($"document-tests-{Guid.NewGuid()}")
            .Options;

        return new DocumentNotarizationDbContext(options);
    }

    [Fact]
    public async Task CreateDocument_PersistsFirstVersionAndRegistersOnChain()
    {
        await using var db = CreateDbContext();
        var service = CreateService(db, new FakeBlockchainService());

        var document = await service.CreateDocumentAsync("Document A", CreateFile("v1-content"), "owner-1", "0x1111111111111111111111111111111111111111");

        Assert.Single(document.Versions);
        Assert.Equal(1, document.Versions[0].VersionNumber);

        var stored = await db.DocumentVersions.AsNoTracking().SingleAsync();
        Assert.Equal(DocumentVersionStatus.RegisteredOnChain, stored.Status);
    }

    [Fact]
    public async Task AddVersion_LinksToPreviousVersion()
    {
        await using var db = CreateDbContext();
        var service = CreateService(db, new FakeBlockchainService());

        var document = await service.CreateDocumentAsync("Document B", CreateFile("v1"), "owner-1", "0x1111111111111111111111111111111111111111");
        var version = await service.AddVersionAsync(document.Id, CreateFile("v2"), "owner-1");

        Assert.Equal(2, version.VersionNumber);
        Assert.Equal(1, version.PreviousVersionNumber);
    }

    [Fact]
    public async Task AddVersion_RejectsNonOwner()
    {
        await using var db = CreateDbContext();
        var service = CreateService(db, new FakeBlockchainService());

        var document = await service.CreateDocumentAsync("Document C", CreateFile("v1"), "owner-1", "0x1111111111111111111111111111111111111111");

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            service.AddVersionAsync(document.Id, CreateFile("v2"), "intruder"));
    }

    [Fact]
    public async Task CreateDocument_MarksVersionFailedWhenBlockchainFails()
    {
        await using var db = CreateDbContext();
        var service = CreateService(db, new FakeBlockchainService { FailTransactions = true });

        var document = await service.CreateDocumentAsync("Document D", CreateFile("v1"), "owner-1", "0x1111111111111111111111111111111111111111");

        var stored = await db.DocumentVersions.AsNoTracking().SingleAsync(v => v.DocumentId == document.Id);
        Assert.Equal(DocumentVersionStatus.BlockchainRegistrationFailed, stored.Status);
    }

    [Fact]
    public async Task VerifyVersion_DetectsMatchingAndTamperedContent()
    {
        await using var db = CreateDbContext();
        var service = CreateService(db, new FakeBlockchainService());

        var document = await service.CreateDocumentAsync("Document E", CreateFile("original"), "owner-1", "0x1111111111111111111111111111111111111111");

        var valid = await service.VerifyVersionAsync(document.Id, 1, CreateFile("original"));
        Assert.True(valid.MatchesDatabase);
        Assert.True(valid.MatchesBlockchain);

        var invalid = await service.VerifyVersionAsync(document.Id, 1, CreateFile("tampered"));
        Assert.False(invalid.MatchesDatabase);
        Assert.False(invalid.MatchesBlockchain);
    }

    [Fact]
    public async Task CreateDocument_RejectsDisallowedFileExtension()
    {
        await using var db = CreateDbContext();
        var service = CreateService(db, new FakeBlockchainService());

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.CreateDocumentAsync("Document F", CreateFile("content", "malware.exe"), "owner-1", "0x1111111111111111111111111111111111111111"));
    }

    [Fact]
    public async Task RevokeLatestVersion_MarksLatestAsRevoked_ForOwner()
    {
        await using var db = CreateDbContext();
        var blockchain = new FakeBlockchainService();
        var service = CreateService(db, blockchain);

        var document = await service.CreateDocumentAsync("Document G", CreateFile("v1"), "owner-1", "0x1111111111111111111111111111111111111111");
        await service.AddVersionAsync(document.Id, CreateFile("v2"), "owner-1");

        var revoked = await service.RevokeLatestVersionAsync(document.Id, "owner-1");

        Assert.Equal(2, revoked.VersionNumber);
        Assert.Equal(DocumentVersionStatus.Revoked, revoked.Status);

        var storedLatest = await db.DocumentVersions.AsNoTracking().SingleAsync(v => v.DocumentId == document.Id && v.VersionNumber == 2);
        Assert.Equal(DocumentVersionStatus.Revoked, storedLatest.Status);
    }

    [Fact]
    public async Task RevokeLatestVersion_RejectsNonOwner()
    {
        await using var db = CreateDbContext();
        var service = CreateService(db, new FakeBlockchainService());

        var document = await service.CreateDocumentAsync("Document H", CreateFile("v1"), "owner-1", "0x1111111111111111111111111111111111111111");

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            service.RevokeLatestVersionAsync(document.Id, "intruder"));
    }

    [Fact]
    public async Task RevokeLatestVersion_ThrowsWhenBlockchainRevocationFails()
    {
        await using var db = CreateDbContext();
        var blockchain = new FakeBlockchainService();
        var service = CreateService(db, blockchain);

        var document = await service.CreateDocumentAsync("Document I", CreateFile("v1"), "owner-1", "0x1111111111111111111111111111111111111111");
        blockchain.FailTransactions = true;

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.RevokeLatestVersionAsync(document.Id, "owner-1"));

        var stored = await db.DocumentVersions.AsNoTracking().SingleAsync(v => v.DocumentId == document.Id && v.VersionNumber == 1);
        Assert.Equal(DocumentVersionStatus.RegisteredOnChain, stored.Status);
    }

    public void Dispose()
    {
        if (Directory.Exists(_rootPath))
        {
            Directory.Delete(_rootPath, recursive: true);
        }

        GC.SuppressFinalize(this);
    }
}
