using Blockchain.Application.Dtos;
using Blockchain.Domain.Entities;

namespace Blockchain.Application.Mapping;

public static class DocumentMappings
{
    public static DocumentDto ToDto(this Document document)
    {
        return new DocumentDto(
            document.Id,
            document.ExternalDocumentId,
            document.Title,
            document.OwnerId,
            document.OwnerWalletAddress,
            document.CreatedAt,
            document.Versions.OrderBy(v => v.VersionNumber).Select(ToDto).ToList());
    }

    public static DocumentVersionDto ToDto(this DocumentVersion version)
    {
        return new DocumentVersionDto(
            version.Id,
            version.DocumentId,
            version.VersionNumber,
            version.PreviousVersionNumber,
            version.Sha256Hash,
            version.OriginalFileName,
            version.FileSizeBytes,
            version.Status,
            version.CreatedAt);
    }

    public static ApprovalRequestDto ToDto(this ApprovalRequest request)
    {
        return new ApprovalRequestDto(
            request.Id,
            request.OnChainApprovalId,
            request.DocumentId,
            request.DocumentVersionId,
            request.VersionNumber,
            request.Status,
            request.CreatedAt,
            request.Decisions
                .OrderBy(d => d.ApproverWalletAddress)
                .Select(d => new ApprovalDecisionDto(d.ApproverWalletAddress, d.Status, d.DecidedAt, d.TransactionHash))
                .ToList());
    }
}
