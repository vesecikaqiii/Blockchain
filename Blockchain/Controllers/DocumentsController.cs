using Blockchain.Api.Extensions;
using Blockchain.Application.Abstractions;
using Blockchain.Application.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Blockchain.Controllers;

[ApiController]
[Authorize]
[Route("api/documents")]
public class DocumentsController(IDocumentService documentService, IApprovalService approvalService) : ControllerBase
{
    [HttpPost]
    public async Task<ActionResult<DocumentDto>> CreateDocument([FromForm] CreateDocumentForm form, CancellationToken cancellationToken)
    {
        try
        {
            var document = await documentService.CreateDocumentAsync(
                form.Title,
                form.File,
                User.GetUserId(),
                User.GetWalletAddress(),
                cancellationToken);

            return CreatedAtAction(nameof(GetDocument), new { id = document.Id }, document);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(ex.Message);
        }
    }

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<DocumentDto>>> GetDocuments(CancellationToken cancellationToken)
    {
        return Ok(await documentService.GetDocumentsAsync(cancellationToken));
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<DocumentDto>> GetDocument(Guid id, CancellationToken cancellationToken)
    {
        var document = await documentService.GetDocumentAsync(id, cancellationToken);
        return document is null ? NotFound() : Ok(document);
    }

    [HttpPost("{id:guid}/versions")]
    public async Task<ActionResult<DocumentVersionDto>> AddVersion(Guid id, [FromForm] CreateVersionForm form, CancellationToken cancellationToken)
    {
        try
        {
            var version = await documentService.AddVersionAsync(id, form.File, User.GetUserId(), cancellationToken);
            return Ok(version);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(ex.Message);
        }
        catch (UnauthorizedAccessException ex)
        {
            return Forbid(ex.Message);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(ex.Message);
        }
    }

    [HttpGet("{id:guid}/versions")]
    public async Task<ActionResult<IReadOnlyList<DocumentVersionDto>>> GetVersions(Guid id, CancellationToken cancellationToken)
    {
        return Ok(await documentService.GetVersionsAsync(id, cancellationToken));
    }

    [HttpGet("{id:guid}/versions/{versionNumber:int}")]
    public async Task<ActionResult<DocumentVersionDto>> GetVersion(Guid id, int versionNumber, CancellationToken cancellationToken)
    {
        var version = await documentService.GetVersionAsync(id, versionNumber, cancellationToken);
        return version is null ? NotFound() : Ok(version);
    }

    [HttpPost("{id:guid}/versions/latest/revoke")]
    public async Task<ActionResult<DocumentVersionDto>> RevokeLatestVersion(Guid id, CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await documentService.RevokeLatestVersionAsync(id, User.GetUserId(), cancellationToken));
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(ex.Message);
        }
        catch (UnauthorizedAccessException ex)
        {
            return Forbid(ex.Message);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(ex.Message);
        }
    }

    [HttpPost("{id:guid}/versions/{versionNumber:int}/verify")]
    public async Task<ActionResult<VerificationResultDto>> VerifyVersion(
        Guid id,
        int versionNumber,
        [FromForm] VerifyVersionForm form,
        CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await documentService.VerifyVersionAsync(id, versionNumber, form.File, cancellationToken));
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(ex.Message);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(ex.Message);
        }
    }

    [HttpPost("{id:guid}/versions/{versionNumber:int}/approvals")]
    public async Task<ActionResult<ApprovalRequestDto>> CreateApprovalRequest(
        Guid id,
        int versionNumber,
        [FromBody] CreateApprovalRequestDto request,
        CancellationToken cancellationToken)
    {
        try
        {
            var approval = await approvalService.CreateApprovalRequestAsync(id, versionNumber, request, User.GetUserId(), cancellationToken);
            return Ok(approval);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(ex.Message);
        }
        catch (UnauthorizedAccessException ex)
        {
            return Forbid(ex.Message);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(ex.Message);
        }
    }

    [HttpGet("{id:guid}/approvals")]
    public async Task<ActionResult<IReadOnlyList<ApprovalRequestDto>>> GetApprovals(Guid id, CancellationToken cancellationToken)
    {
        return Ok(await approvalService.GetApprovalsForDocumentAsync(id, cancellationToken));
    }
}
