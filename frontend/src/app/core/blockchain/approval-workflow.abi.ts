/**
 * Minimal ApprovalWorkflow ABI fragments required by the browser wallet flow.
 * Kept in sync with contracts/ApprovalWorkflow.sol.
 */
export const APPROVAL_WORKFLOW_ABI = [
  'function submitDecision(uint256 approvalId, bool approved)',
  'function getApprovalRequest(uint256 approvalId) view returns (bytes32 documentId, uint256 versionNumber, address requester, address approverOne, address approverTwo, uint8 status, uint256 createdAt)',
  'function getDecision(uint256 approvalId, address approver) view returns (bool hasVoted, bool approved, uint256 timestamp)',
  'event ApprovalDecisionSubmitted(uint256 indexed approvalId, address indexed approver, bool approved, uint256 timestamp)'
] as const;

/** Mirrors the Solidity ApprovalStatus enum. */
export enum OnChainApprovalStatus {
  Pending = 0,
  Approved = 1,
  Rejected = 2
}
