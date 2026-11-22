using System.ComponentModel.DataAnnotations;

namespace Blockchain.Application.Dtos;

public class CreateDocumentForm
{
    [Required]
    [StringLength(256, MinimumLength = 1)]
    public string Title { get; set; } = string.Empty;

    [Required]
    public IFormFile File { get; set; } = null!;
}

public class CreateVersionForm
{
    [Required]
    public IFormFile File { get; set; } = null!;
}

public class VerifyVersionForm
{
    [Required]
    public IFormFile File { get; set; } = null!;
}

public class CreateApprovalRequestDto
{
    [Required]
    [RegularExpression("^0x[a-fA-F0-9]{40}$", ErrorMessage = "ApproverOne must be a valid Ethereum address.")]
    public string ApproverOne { get; set; } = string.Empty;

    [Required]
    [RegularExpression("^0x[a-fA-F0-9]{40}$", ErrorMessage = "ApproverTwo must be a valid Ethereum address.")]
    public string ApproverTwo { get; set; } = string.Empty;
}

/// <summary>
/// Synchronization request for an approval decision that the approver already signed and
/// submitted from their own wallet. Only the transaction hash is accepted; the decision,
/// approver and resulting status are derived from on-chain evidence.
/// </summary>
public class ConfirmDecisionDto
{
    [Required]
    [RegularExpression("^0x[a-fA-F0-9]{64}$", ErrorMessage = "TransactionHash must be a 32-byte hex transaction hash.")]
    public string TransactionHash { get; set; } = string.Empty;
}
