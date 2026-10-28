using Blockchain.Application.Abstractions;
using Blockchain.Application.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Blockchain.Controllers;

[ApiController]
[Authorize]
[Route("api/approvals")]
public class ApprovalsController(IApprovalService approvalService) : ControllerBase
{
    /// <summary>
    /// Synchronizes the database with an approval decision transaction that the approver signed
    /// in their own wallet. The backend re-verifies the transaction on-chain before updating.
    /// Safe to retry with the same transaction hash.
    /// </summary>
    [HttpPost("{approvalId:guid}/decisions/confirm")]
    public async Task<ActionResult<ApprovalRequestDto>> ConfirmDecision(
        Guid approvalId,
        [FromBody] ConfirmDecisionDto request,
        CancellationToken cancellationToken)
    {
        try
        {
            var approval = await approvalService.ConfirmDecisionAsync(
                approvalId,
                request.TransactionHash,
                cancellationToken);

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

    [HttpGet("{approvalId:guid}")]
    public async Task<ActionResult<ApprovalRequestDto>> GetApproval(Guid approvalId, CancellationToken cancellationToken)
    {
        var approval = await approvalService.GetApprovalAsync(approvalId, cancellationToken);
        return approval is null ? NotFound() : Ok(approval);
    }
}
