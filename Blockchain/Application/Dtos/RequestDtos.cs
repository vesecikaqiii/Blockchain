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

public class SubmitDecisionDto
{
    [Required]
    public bool Approved { get; set; }

    [Required]
    [StringLength(132)]
    public string SignedMessage { get; set; } = string.Empty;
}
