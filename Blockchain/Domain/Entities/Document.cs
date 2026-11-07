namespace Blockchain.Domain.Entities;

public class Document
{
    public Guid Id { get; set; }

    public string ExternalDocumentId { get; set; } = string.Empty;

    public string Title { get; set; } = string.Empty;

    public string OwnerId { get; set; } = string.Empty;

    public string OwnerWalletAddress { get; set; } = string.Empty;

    public DateTimeOffset CreatedAt { get; set; }

    public DateTimeOffset UpdatedAt { get; set; }

    public ICollection<DocumentVersion> Versions { get; set; } = new List<DocumentVersion>();

    public ICollection<ApprovalRequest> ApprovalRequests { get; set; } = new List<ApprovalRequest>();
}