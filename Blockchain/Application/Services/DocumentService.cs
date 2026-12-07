using System.Security.Cryptography;
using System.Text;
using Blockchain.Application.Abstractions;
using Blockchain.Application.Dtos;
using Blockchain.Application.Mapping;
using Blockchain.Domain.Entities;
using Blockchain.Domain.Enums;
using Blockchain.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Blockchain.Application.Services;

public class DocumentService(
    DocumentNotarizationDbContext dbContext,
    IDocumentHashService hashService,
    IDocumentFileStorage fileStorage,
    IBlockchainService blockchainService,
    ILogger<DocumentService> logger) : IDocumentService
{
    public async Task<DocumentDto> CreateDocumentAsync(
        string title,
        IFormFile file,
        string userId,
        string walletAddress,
        CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(title);
        ArgumentNullException.ThrowIfNull(file);

        fileStorage.ValidateFile(file.FileName, file.Length);

        await using var uploadStream = file.OpenReadStream();
        using var buffer = new MemoryStream();
        await uploadStream.CopyToAsync(buffer, cancellationToken);
        buffer.Position = 0;

        var hash = await hashService.ComputeSha256Async(buffer, cancellationToken);
        var storageReference = await fileStorage.SaveAsync(buffer, file.FileName, cancellationToken);

        var now = DateTimeOffset.UtcNow;
        var documentId = Guid.NewGuid();
        var externalDocumentId = CreateExternalDocumentId(documentId);

        var document = new Document
        {
            Id = documentId,
            ExternalDocumentId = externalDocumentId,
            Title = title,
            OwnerId = userId,
            OwnerWalletAddress = walletAddress,
            CreatedAt = now,
            UpdatedAt = now
        };

        var version = new DocumentVersion
        {
            Id = Guid.NewGuid(),
            DocumentId = documentId,
            VersionNumber = 1,
            PreviousVersionNumber = null,
            Sha256Hash = hash,
            StorageReference = storageReference,
            OriginalFileName = file.FileName,
            FileSizeBytes = file.Length,
            Status = DocumentVersionStatus.PendingBlockchainRegistration,
            CreatedAt = now,
            UpdatedAt = now
        };

        document.Versions.Add(version);
        dbContext.Documents.Add(document);
        await dbContext.SaveChangesAsync(cancellationToken);

        var result = await blockchainService.RegisterDocumentAsync(externalDocumentId, hash, cancellationToken);
        await ApplyRegistrationResultAsync(version, result, "RegisterDocument", cancellationToken);

        return document.ToDto();
    }

    public async Task<IReadOnlyList<DocumentDto>> GetDocumentsAsync(CancellationToken cancellationToken = default)
    {
        var documents = await dbContext.Documents
            .Include(d => d.Versions)
            .AsNoTracking()
            .OrderBy(d => d.CreatedAt)
            .ToListAsync(cancellationToken);

        return documents.Select(d => d.ToDto()).ToList();
    }

    public async Task<DocumentDto?> GetDocumentAsync(Guid documentId, CancellationToken cancellationToken = default)
    {
        var document = await dbContext.Documents
            .Include(d => d.Versions)
            .AsNoTracking()
            .FirstOrDefaultAsync(d => d.Id == documentId, cancellationToken);

        return document?.ToDto();
    }

    public async Task<DocumentVersionDto> AddVersionAsync(
        Guid documentId,
        IFormFile file,
        string userId,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(file);

        var document = await dbContext.Documents
            .Include(d => d.Versions)
            .FirstOrDefaultAsync(d => d.Id == documentId, cancellationToken)
            ?? throw new KeyNotFoundException("Document not found.");

        if (!string.Equals(document.OwnerId, userId, StringComparison.Ordinal))
        {
            throw new UnauthorizedAccessException("Only the document owner can add new versions.");
        }

        fileStorage.ValidateFile(file.FileName, file.Length);

        await using var uploadStream = file.OpenReadStream();
        using var buffer = new MemoryStream();
        await uploadStream.CopyToAsync(buffer, cancellationToken);
        buffer.Position = 0;

        var hash = await hashService.ComputeSha256Async(buffer, cancellationToken);
        var storageReference = await fileStorage.SaveAsync(buffer, file.FileName, cancellationToken);

        var previousVersionNumber = document.Versions.Max(v => v.VersionNumber);
        var now = DateTimeOffset.UtcNow;

        var version = new DocumentVersion
        {
            Id = Guid.NewGuid(),
            DocumentId = document.Id,
            VersionNumber = previousVersionNumber + 1,
            PreviousVersionNumber = previousVersionNumber,
            Sha256Hash = hash,
            StorageReference = storageReference,
            OriginalFileName = file.FileName,
            FileSizeBytes = file.Length,
            Status = DocumentVersionStatus.PendingBlockchainRegistration,
            CreatedAt = now,
            UpdatedAt = now
        };

        document.UpdatedAt = now;
        dbContext.DocumentVersions.Add(version);
        await dbContext.SaveChangesAsync(cancellationToken);

        var result = await blockchainService.RegisterVersionAsync(document.ExternalDocumentId, hash, cancellationToken);
        await ApplyRegistrationResultAsync(version, result, "RegisterVersion", cancellationToken);

        return version.ToDto();
    }

    public async Task<DocumentVersionDto> RevokeLatestVersionAsync(
        Guid documentId,
        string userId,
        CancellationToken cancellationToken = default)
    {
        var document = await dbContext.Documents
            .Include(d => d.Versions)
            .FirstOrDefaultAsync(d => d.Id == documentId, cancellationToken)
            ?? throw new KeyNotFoundException("Document not found.");

        if (!string.Equals(document.OwnerId, userId, StringComparison.Ordinal))
        {
            throw new UnauthorizedAccessException("Only the document owner can revoke the latest version.");
        }

        var latestVersion = document.Versions
            .OrderByDescending(v => v.VersionNumber)
            .FirstOrDefault()
            ?? throw new InvalidOperationException("Document has no versions to revoke.");

        if (latestVersion.Status == DocumentVersionStatus.Revoked)
        {
            throw new InvalidOperationException("The latest version is already revoked.");
        }

        if (latestVersion.Status != DocumentVersionStatus.RegisteredOnChain)
        {
            throw new InvalidOperationException("Only latest versions already registered on-chain can be revoked.");
        }

        var result = await blockchainService.RevokeLatestVersionAsync(document.ExternalDocumentId, cancellationToken);

        if (!string.IsNullOrWhiteSpace(result.TransactionHash))
        {
            dbContext.BlockchainTransactions.Add(new BlockchainTransaction
            {
                Id = Guid.NewGuid(),
                TransactionHash = result.TransactionHash,
                ContractAddress = string.Empty,
                ChainId = 0,
                Operation = "RevokeLatestVersion",
                Status = result.Succeeded ? BlockchainTransactionStatus.Confirmed : BlockchainTransactionStatus.Failed,
                DocumentId = document.Id,
                DocumentVersionId = latestVersion.Id,
                FailureReason = result.FailureReason,
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = DateTimeOffset.UtcNow
            });
        }

        if (!result.Succeeded)
        {
            logger.LogError(
                "Blockchain operation {Operation} failed for version {VersionId}: {Reason}",
                "RevokeLatestVersion",
                latestVersion.Id,
                result.FailureReason);

            await dbContext.SaveChangesAsync(cancellationToken);
            throw new InvalidOperationException("Latest-version revocation failed on-chain.");
        }

        latestVersion.Status = DocumentVersionStatus.Revoked;
        latestVersion.UpdatedAt = DateTimeOffset.UtcNow;
        document.UpdatedAt = latestVersion.UpdatedAt;

        await dbContext.SaveChangesAsync(cancellationToken);
        return latestVersion.ToDto();
    }

    public async Task<IReadOnlyList<DocumentVersionDto>> GetVersionsAsync(Guid documentId, CancellationToken cancellationToken = default)
    {
        var versions = await dbContext.DocumentVersions
            .AsNoTracking()
            .Where(v => v.DocumentId == documentId)
            .OrderBy(v => v.VersionNumber)
            .ToListAsync(cancellationToken);

        return versions.Select(v => v.ToDto()).ToList();
    }

    public async Task<DocumentVersionDto?> GetVersionAsync(Guid documentId, int versionNumber, CancellationToken cancellationToken = default)
    {
        var version = await dbContext.DocumentVersions
            .AsNoTracking()
            .FirstOrDefaultAsync(v => v.DocumentId == documentId && v.VersionNumber == versionNumber, cancellationToken);

        return version?.ToDto();
    }

    public async Task<VerificationResultDto> VerifyVersionAsync(
        Guid documentId,
        int versionNumber,
        IFormFile file,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(file);

        var document = await dbContext.Documents
            .AsNoTracking()
            .FirstOrDefaultAsync(d => d.Id == documentId, cancellationToken)
            ?? throw new KeyNotFoundException("Document not found.");

        var version = await dbContext.DocumentVersions
            .AsNoTracking()
            .FirstOrDefaultAsync(v => v.DocumentId == documentId && v.VersionNumber == versionNumber, cancellationToken)
            ?? throw new KeyNotFoundException("Document version not found.");

        fileStorage.ValidateFile(file.FileName, file.Length);

        await using var uploadStream = file.OpenReadStream();
        var computedHash = await hashService.ComputeSha256Async(uploadStream, cancellationToken);

        var matchesDatabase = string.Equals(computedHash, version.Sha256Hash, StringComparison.OrdinalIgnoreCase);

        bool matchesBlockchain;
        try
        {
            matchesBlockchain = await blockchainService.VerifyHashAsync(document.ExternalDocumentId, versionNumber, computedHash, cancellationToken);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Blockchain verification failed for document {DocumentId} version {VersionNumber}.", documentId, versionNumber);
            matchesBlockchain = false;
        }

        return new VerificationResultDto(documentId, versionNumber, computedHash, version.Sha256Hash, matchesDatabase, matchesBlockchain);
    }

    private async Task ApplyRegistrationResultAsync(
        DocumentVersion version,
        BlockchainTransactionResult result,
        string operation,
        CancellationToken cancellationToken)
    {
        version.Status = result.Succeeded
            ? DocumentVersionStatus.RegisteredOnChain
            : DocumentVersionStatus.BlockchainRegistrationFailed;
        version.UpdatedAt = DateTimeOffset.UtcNow;

        if (!string.IsNullOrWhiteSpace(result.TransactionHash))
        {
            dbContext.BlockchainTransactions.Add(new BlockchainTransaction
            {
                Id = Guid.NewGuid(),
                TransactionHash = result.TransactionHash,
                ContractAddress = string.Empty,
                ChainId = 0,
                Operation = operation,
                Status = result.Succeeded ? BlockchainTransactionStatus.Confirmed : BlockchainTransactionStatus.Failed,
                DocumentId = version.DocumentId,
                DocumentVersionId = version.Id,
                FailureReason = result.FailureReason,
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = DateTimeOffset.UtcNow
            });
        }

        if (!result.Succeeded)
        {
            logger.LogError("Blockchain operation {Operation} failed for version {VersionId}: {Reason}", operation, version.Id, result.FailureReason);
        }

        await dbContext.SaveChangesAsync(cancellationToken);
    }

    private static string CreateExternalDocumentId(Guid documentId)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(documentId.ToString("N")));
        return $"0x{Convert.ToHexString(bytes).ToLowerInvariant()}";
    }
}
