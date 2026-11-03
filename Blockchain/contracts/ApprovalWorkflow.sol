// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IDocumentRegistry {
	function getDocumentOwner(bytes32 documentId) external view returns (address);
	function versionExists(bytes32 documentId, uint256 versionNumber) external view returns (bool);
}

contract ApprovalWorkflow {
	enum ApprovalStatus {
		Pending,
		Approved,
		Rejected
	}

	struct Decision {
		bool hasVoted;
		bool approved;
		uint256 timestamp;
	}

	struct ApprovalRequest {
		bool exists;
		uint256 approvalId;
		bytes32 documentId;
		uint256 versionNumber;
		address requester;
		address approverOne;
		address approverTwo;
		ApprovalStatus status;
		uint256 createdAt;
	}

	uint256 private nextApprovalId = 1;
	address public immutable admin;
	IDocumentRegistry public immutable documentRegistry;

	mapping(uint256 => ApprovalRequest) private approvalRequests;
	mapping(uint256 => mapping(address => Decision)) private decisions;
	mapping(address => bool) public authorizedRequesters;

	event ApprovalRequestCreated(
		uint256 indexed approvalId,
		bytes32 indexed documentId,
		uint256 indexed versionNumber,
		address requester,
		address approverOne,
		address approverTwo,
		uint256 timestamp
	);
	event ApprovalDecisionSubmitted(uint256 indexed approvalId, address indexed approver, bool approved, uint256 timestamp);

	error NotAdmin();
	error UnauthorizedRequester();
	error InvalidApprovers();
	error ApprovalNotFound();
	error NotAssignedApprover();
	error AlreadyVoted();
	error FinalizedRequest();
	error InvalidDocumentVersion();

	modifier onlyAdmin() {
		if (msg.sender != admin) revert NotAdmin();
		_;
	}

	constructor(address documentRegistryAddress) {
		admin = msg.sender;
		documentRegistry = IDocumentRegistry(documentRegistryAddress);
		authorizedRequesters[msg.sender] = true;
	}

	function setAuthorizedRequester(address requester, bool isAuthorized) external onlyAdmin {
		authorizedRequesters[requester] = isAuthorized;
	}

	function createApprovalRequest(bytes32 documentId, uint256 versionNumber, address approverOne, address approverTwo)
		external
		returns (uint256)
	{
		if (!documentRegistry.versionExists(documentId, versionNumber)) revert InvalidDocumentVersion();
		if (approverOne == address(0) || approverTwo == address(0) || approverOne == approverTwo) revert InvalidApprovers();

		address owner = documentRegistry.getDocumentOwner(documentId);
		if (!(msg.sender == owner || authorizedRequesters[msg.sender])) {
			revert UnauthorizedRequester();
		}

		uint256 approvalId = nextApprovalId;
		nextApprovalId++;

		approvalRequests[approvalId] = ApprovalRequest({
			exists: true,
			approvalId: approvalId,
			documentId: documentId,
			versionNumber: versionNumber,
			requester: msg.sender,
			approverOne: approverOne,
			approverTwo: approverTwo,
			status: ApprovalStatus.Pending,
			createdAt: block.timestamp
		});

		emit ApprovalRequestCreated(approvalId, documentId, versionNumber, msg.sender, approverOne, approverTwo, block.timestamp);
		return approvalId;
	}

	function submitDecision(uint256 approvalId, bool approved) external {
		ApprovalRequest storage request = approvalRequests[approvalId];
		if (!request.exists) revert ApprovalNotFound();
		if (request.status != ApprovalStatus.Pending) revert FinalizedRequest();
		if (msg.sender != request.approverOne && msg.sender != request.approverTwo) revert NotAssignedApprover();

		Decision storage decision = decisions[approvalId][msg.sender];
		if (decision.hasVoted) revert AlreadyVoted();

		decision.hasVoted = true;
		decision.approved = approved;
		decision.timestamp = block.timestamp;

		emit ApprovalDecisionSubmitted(approvalId, msg.sender, approved, block.timestamp);
		_updateStatus(approvalId);
	}

	function getApprovalRequest(uint256 approvalId)
		external
		view
		returns (
			bytes32 documentId,
			uint256 versionNumber,
			address requester,
			address approverOne,
			address approverTwo,
			ApprovalStatus status,
			uint256 createdAt
		)
	{
		ApprovalRequest storage request = approvalRequests[approvalId];
		if (!request.exists) revert ApprovalNotFound();

		return (
			request.documentId,
			request.versionNumber,
			request.requester,
			request.approverOne,
			request.approverTwo,
			request.status,
			request.createdAt
		);
	}

	function getDecision(uint256 approvalId, address approver) external view returns (bool hasVoted, bool approved, uint256 timestamp) {
		ApprovalRequest storage request = approvalRequests[approvalId];
		if (!request.exists) revert ApprovalNotFound();
		if (approver != request.approverOne && approver != request.approverTwo) revert NotAssignedApprover();

		Decision storage decision = decisions[approvalId][approver];
		return (decision.hasVoted, decision.approved, decision.timestamp);
	}

	function _updateStatus(uint256 approvalId) private {
		ApprovalRequest storage request = approvalRequests[approvalId];
		Decision storage first = decisions[approvalId][request.approverOne];
		Decision storage second = decisions[approvalId][request.approverTwo];

		if ((first.hasVoted && !first.approved) || (second.hasVoted && !second.approved)) {
			request.status = ApprovalStatus.Rejected;
			return;
		}

		if (first.hasVoted && first.approved && second.hasVoted && second.approved) {
			request.status = ApprovalStatus.Approved;
		}
	}
}