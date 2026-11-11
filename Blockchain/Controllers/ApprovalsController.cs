using Blockchain.Api.Extensions;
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
    [HttpPost("{approvalId:guid}/decisions")]
    public async Task<ActionResult<ApprovalRequestDto>> SubmitDecision(
        Guid approvalId,
        [FromBody] SubmitDecisionDto request,
        CancellationToken cancellationToken)
    {
        try
        {
            var approval = await approvalService.SubmitDecisionAsync(
                approvalId,
                request.Approved,
                User.GetWalletAddress(),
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
