using Blockchain.Application.Dtos;

namespace Blockchain.Application.Abstractions;

public interface IDocumentService
{
    Task<DocumentDto> CreateDocumentAsync(string title, IFormFile file, string userId, string walletAddress, CancellationToken cancellationToken = default);

    Task<IReadOnlyList<DocumentDto>> GetDocumentsAsync(CancellationToken cancellationToken = default);

    Task<DocumentDto?> GetDocumentAsync(Guid documentId, CancellationToken cancellationToken = default);

    Task<DocumentVersionDto> AddVersionAsync(Guid documentId, IFormFile file, string userId, CancellationToken cancellationToken = default);

    Task<IReadOnlyList<DocumentVersionDto>> GetVersionsAsync(Guid documentId, CancellationToken cancellationToken = default);

    Task<DocumentVersionDto?> GetVersionAsync(Guid documentId, int versionNumber, CancellationToken cancellationToken = default);

    Task<DocumentVersionDto> RevokeLatestVersionAsync(Guid documentId, string userId, CancellationToken cancellationToken = default);

    Task<VerificationResultDto> VerifyVersionAsync(Guid documentId, int versionNumber, IFormFile file, CancellationToken cancellationToken = default);
}

public interface IApprovalService
{
    Task<ApprovalRequestDto> CreateApprovalRequestAsync(
        Guid documentId,
        int versionNumber,
        CreateApprovalRequestDto request,
        string userId,
        CancellationToken cancellationToken = default);

    Task<ApprovalRequestDto> ConfirmDecisionAsync(
        Guid approvalId,
        string transactionHash,
        CancellationToken cancellationToken = default);

    Task<ApprovalRequestDto?> GetApprovalAsync(Guid approvalId, CancellationToken cancellationToken = default);

    Task<IReadOnlyList<ApprovalRequestDto>> GetApprovalsForDocumentAsync(Guid documentId, CancellationToken cancellationToken = default);
}
