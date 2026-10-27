using Blockchain.Domain.Enums;

namespace Blockchain.Application.Dtos;

public record DocumentDto(
    Guid Id,
    string ExternalDocumentId,
    string Title,
    string OwnerId,
    string OwnerWalletAddress,
    DateTimeOffset CreatedAt,
    IReadOnlyList<DocumentVersionDto> Versions);

public record DocumentVersionDto(
    Guid Id,
    Guid DocumentId,
    int VersionNumber,
    int? PreviousVersionNumber,
    string Sha256Hash,
    string OriginalFileName,
    long FileSizeBytes,
    DocumentVersionStatus Status,
    DateTimeOffset CreatedAt);

public record ApprovalDecisionDto(
    string ApproverWalletAddress,
    ApprovalDecisionStatus Status,
    DateTimeOffset? DecidedAt,
    string? TransactionHash);

public record ApprovalRequestDto(
    Guid Id,
    long? OnChainApprovalId,
    Guid DocumentId,
    Guid DocumentVersionId,
    int VersionNumber,
    ApprovalRequestStatus Status,
    DateTimeOffset CreatedAt,
    IReadOnlyList<ApprovalDecisionDto> Decisions);

public record VerificationResultDto(
    Guid DocumentId,
    int VersionNumber,
    string ComputedHash,
    string RegisteredHash,
    bool MatchesDatabase,
    bool MatchesBlockchain);
