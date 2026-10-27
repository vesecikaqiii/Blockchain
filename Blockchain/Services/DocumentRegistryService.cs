using Blockchain.Models;

namespace Blockchain.Services;

public class DocumentRegistryService
{
    private readonly List<DocumentRecord> _documents = [];
    private readonly object _syncRoot = new();

    public IReadOnlyCollection<DocumentRecord> GetDocuments()
    {
        lock (_syncRoot)
        {
            return _documents.Select(CloneDocument).ToList();
        }
    }

    public DocumentRecord CreateDocument(string title, string owner)
    {
        lock (_syncRoot)
        {
            var document = new DocumentRecord(Guid.NewGuid(), title, owner, []);
            _documents.Add(document);
            return CloneDocument(document);
        }
    }

    public DocumentVersionRecord AddVersion(Guid documentId, string hash)
    {
        lock (_syncRoot)
        {
            var document = FindDocument(documentId);
            var nextVersion = document.Versions.Count + 1;
            var version = new DocumentVersionRecord(
                Guid.NewGuid(),
                nextVersion,
                hash,
                DateTimeOffset.UtcNow,
                []);

            document.Versions.Add(version);
            return CloneVersion(version);
        }
    }

    public ApprovalRequestRecord CreateApprovalRequest(Guid documentId, Guid versionId, List<string> approvers)
    {
        if (approvers.Count == 0)
        {
            throw new InvalidOperationException("At least one approver is required.");
        }

        lock (_syncRoot)
        {
            var version = FindVersion(documentId, versionId);

            var approval = new ApprovalRequestRecord(
                Guid.NewGuid(),
                versionId,
                ApprovalStatus.Pending,
                DateTimeOffset.UtcNow,
                approvers.Select(a => new ApproverDecisionRecord(a, ApprovalStatus.Pending, null)).ToList());

            version.ApprovalRequests.Add(approval);
            return CloneApproval(approval);
        }
    }

    public ApprovalRequestRecord SubmitDecision(Guid documentId, Guid versionId, Guid approvalRequestId, string approver, bool approve)
    {
        lock (_syncRoot)
        {
            var version = FindVersion(documentId, versionId);
            var approval = version.ApprovalRequests.SingleOrDefault(a => a.ApprovalRequestId == approvalRequestId)
                ?? throw new KeyNotFoundException("Approval request not found.");

            if (approval.Status != ApprovalStatus.Pending)
            {
                throw new InvalidOperationException("Approval request is already closed.");
            }

            var approverDecision = approval.Approvers.SingleOrDefault(a =>
                string.Equals(a.Approver, approver, StringComparison.OrdinalIgnoreCase))
                ?? throw new KeyNotFoundException("Approver is not part of this request.");

            if (approverDecision.Status != ApprovalStatus.Pending)
            {
                throw new InvalidOperationException("Approver has already submitted a decision.");
            }

            var decisionStatus = approve ? ApprovalStatus.Approved : ApprovalStatus.Rejected;
            var updatedApprovers = approval.Approvers
                .Select(a => string.Equals(a.Approver, approver, StringComparison.OrdinalIgnoreCase)
                    ? a with { Status = decisionStatus, DecidedAt = DateTimeOffset.UtcNow }
                    : a)
                .ToList();

            var aggregateStatus = updatedApprovers.Any(a => a.Status == ApprovalStatus.Rejected)
                ? ApprovalStatus.Rejected
                : updatedApprovers.All(a => a.Status == ApprovalStatus.Approved)
                    ? ApprovalStatus.Approved
                    : ApprovalStatus.Pending;

            var updatedApproval = approval with
            {
                Status = aggregateStatus,
                Approvers = updatedApprovers
            };

            var approvalIndex = version.ApprovalRequests.FindIndex(a => a.ApprovalRequestId == approvalRequestId);
            version.ApprovalRequests[approvalIndex] = updatedApproval;

            return CloneApproval(updatedApproval);
        }
    }

    public void SeedSampleData()
    {
        lock (_syncRoot)
        {
            if (_documents.Count > 0)
            {
                return;
            }

            var approvers = new List<string> { "SignerA", "SignerB" };

            for (var i = 1; i <= 3; i++)
            {
                var document = new DocumentRecord(Guid.NewGuid(), $"Document-{i}", $"Party-{i}", []);
                _documents.Add(document);

                for (var versionNumber = 1; versionNumber <= 2; versionNumber++)
                {
                    var version = new DocumentVersionRecord(
                        Guid.NewGuid(),
                        versionNumber,
                        $"hash-doc-{i}-v{versionNumber}",
                        DateTimeOffset.UtcNow,
                        []);

                    var approval = new ApprovalRequestRecord(
                        Guid.NewGuid(),
                        version.VersionId,
                        ApprovalStatus.Pending,
                        DateTimeOffset.UtcNow,
                        approvers.Select(a => new ApproverDecisionRecord(a, ApprovalStatus.Pending, null)).ToList());

                    version.ApprovalRequests.Add(approval);
                    document.Versions.Add(version);
                }
            }
        }
    }

    private DocumentRecord FindDocument(Guid documentId)
    {
        return _documents.SingleOrDefault(d => d.Id == documentId)
            ?? throw new KeyNotFoundException("Document not found.");
    }

    private DocumentVersionRecord FindVersion(Guid documentId, Guid versionId)
    {
        var document = FindDocument(documentId);
        return document.Versions.SingleOrDefault(v => v.VersionId == versionId)
            ?? throw new KeyNotFoundException("Version not found.");
    }

    private static DocumentRecord CloneDocument(DocumentRecord document)
    {
        return new DocumentRecord(
            document.Id,
            document.Title,
            document.Owner,
            document.Versions.Select(CloneVersion).ToList());
    }

    private static DocumentVersionRecord CloneVersion(DocumentVersionRecord version)
    {
        return new DocumentVersionRecord(
            version.VersionId,
            version.VersionNumber,
            version.Hash,
            version.CreatedAt,
            version.ApprovalRequests.Select(CloneApproval).ToList());
    }

    private static ApprovalRequestRecord CloneApproval(ApprovalRequestRecord approval)
    {
        return new ApprovalRequestRecord(
            approval.ApprovalRequestId,
            approval.VersionId,
            approval.Status,
            approval.CreatedAt,
            approval.Approvers.Select(a => new ApproverDecisionRecord(a.Approver, a.Status, a.DecidedAt)).ToList());
    }
}