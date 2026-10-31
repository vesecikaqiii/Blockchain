namespace Blockchain.Models;

public enum ApprovalStatus
{
    Pending,
    Approved,
    Rejected
}

public record DocumentRecord(Guid Id, string Title, string Owner, List<DocumentVersionRecord> Versions);

public record DocumentVersionRecord(
    Guid VersionId,
    int VersionNumber,
    string Hash,
    DateTimeOffset CreatedAt,
    List<ApprovalRequestRecord> ApprovalRequests);

public record ApprovalRequestRecord(
    Guid ApprovalRequestId,
    Guid VersionId,
    ApprovalStatus Status,
    DateTimeOffset CreatedAt,
    List<ApproverDecisionRecord> Approvers);

public record ApproverDecisionRecord(
    string Approver,
    ApprovalStatus Status,
    DateTimeOffset? DecidedAt);

public record CreateDocumentRequest(string Title, string Owner);

public record AddVersionRequest(string Hash);

public record CreateApprovalRequest(List<string> Approvers);

public record SubmitApprovalDecisionRequest(string Approver, bool Approve);