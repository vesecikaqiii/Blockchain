using Blockchain.Models;
using Blockchain.Services;
using Microsoft.AspNetCore.Mvc;

namespace Blockchain.Controllers;

[ApiController]
[Route("api/documents")]
public class DocumentRegistryController(DocumentRegistryService registryService) : ControllerBase
{
    [HttpGet]
    public ActionResult<IReadOnlyCollection<DocumentRecord>> GetDocuments()
    {
        return Ok(registryService.GetDocuments());
    }

    [HttpPost]
    public ActionResult<DocumentRecord> CreateDocument([FromBody] CreateDocumentRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Title) || string.IsNullOrWhiteSpace(request.Owner))
        {
            return BadRequest("Title and owner are required.");
        }

        var document = registryService.CreateDocument(request.Title, request.Owner);
        return CreatedAtAction(nameof(GetDocuments), new { id = document.Id }, document);
    }

    [HttpPost("{documentId:guid}/versions")]
    public ActionResult<DocumentVersionRecord> AddVersion(Guid documentId, [FromBody] AddVersionRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Hash))
        {
            return BadRequest("Document hash is required.");
        }

        try
        {
            var version = registryService.AddVersion(documentId, request.Hash);
            return Ok(version);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(ex.Message);
        }
    }

    [HttpPost("{documentId:guid}/versions/{versionId:guid}/approvals")]
    public ActionResult<ApprovalRequestRecord> CreateApprovalRequest(
        Guid documentId,
        Guid versionId,
        [FromBody] CreateApprovalRequest request)
    {
        if (request.Approvers is null || request.Approvers.Count == 0)
        {
            return BadRequest("At least one approver is required.");
        }

        try
        {
            var approvalRequest = registryService.CreateApprovalRequest(documentId, versionId, request.Approvers);
            return Ok(approvalRequest);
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

    [HttpPost("{documentId:guid}/versions/{versionId:guid}/approvals/{approvalRequestId:guid}/decisions")]
    public ActionResult<ApprovalRequestRecord> SubmitDecision(
        Guid documentId,
        Guid versionId,
        Guid approvalRequestId,
        [FromBody] SubmitApprovalDecisionRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Approver))
        {
            return BadRequest("Approver is required.");
        }

        try
        {
            var approval = registryService.SubmitDecision(documentId, versionId, approvalRequestId, request.Approver, request.Approve);
            return Ok(approval);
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
}