// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract DocumentRegistry {
	address public immutable admin;

	struct DocumentVersion {
		bytes32 hashValue;
		uint256 versionNumber;
		uint256 timestamp;
		uint256 previousVersionNumber;
		address owner;
	}

	struct Document {
		bool exists;
		address owner;
		uint256 latestVersion;
		mapping(uint256 => DocumentVersion) versions;
		mapping(uint256 => bool) revokedVersions;
	}

	mapping(bytes32 => Document) private documents;
	mapping(address => bool) public authorizedVerifiers;

	event DocumentRegistered(bytes32 indexed documentId, address indexed owner, uint256 indexed versionNumber, bytes32 hashValue, uint256 timestamp);
	event VersionRegistered(bytes32 indexed documentId, address indexed owner, uint256 indexed versionNumber, bytes32 hashValue, uint256 previousVersionNumber, uint256 timestamp);
	event VersionRevoked(bytes32 indexed documentId, address indexed owner, uint256 indexed versionNumber, uint256 timestamp);
	event VerifierAuthorizationUpdated(address indexed verifier, bool isAuthorized);

	error NotDocumentOwner();
	error DocumentAlreadyExists();
	error DocumentNotFound();
	error InvalidHash();
	error InvalidVersion();
	error NotLatestVersion();
	error VersionAlreadyRevoked();
	error NotAuthorizedVerifier();
	error NotAdmin();

	modifier onlyAdmin() {
		if (msg.sender != admin) revert NotAdmin();
		_;
	}

	modifier onlyDocumentOwner(bytes32 documentId) {
		if (!documents[documentId].exists) revert DocumentNotFound();
		if (documents[documentId].owner != msg.sender) revert NotDocumentOwner();
		_;
	}

	constructor() {
		admin = msg.sender;
		authorizedVerifiers[msg.sender] = true;
	}

	function setAuthorizedVerifier(address verifier, bool isAuthorized) external onlyAdmin {
		authorizedVerifiers[verifier] = isAuthorized;
		emit VerifierAuthorizationUpdated(verifier, isAuthorized);
	}

	function registerDocument(bytes32 documentId, bytes32 hashValue) external {
		if (hashValue == bytes32(0)) revert InvalidHash();
		if (documents[documentId].exists) revert DocumentAlreadyExists();

		Document storage doc = documents[documentId];
		doc.exists = true;
		doc.owner = msg.sender;
		doc.latestVersion = 1;

		doc.versions[1] = DocumentVersion({
			hashValue: hashValue,
			versionNumber: 1,
			timestamp: block.timestamp,
			previousVersionNumber: 0,
			owner: msg.sender
		});
		doc.revokedVersions[1] = false;

		emit DocumentRegistered(documentId, msg.sender, 1, hashValue, block.timestamp);
	}

	function registerVersion(bytes32 documentId, bytes32 hashValue) external onlyDocumentOwner(documentId) {
		if (hashValue == bytes32(0)) revert InvalidHash();

		Document storage doc = documents[documentId];
		uint256 newVersion = doc.latestVersion + 1;
		uint256 previousVersion = doc.latestVersion;
		doc.latestVersion = newVersion;

		doc.versions[newVersion] = DocumentVersion({
			hashValue: hashValue,
			versionNumber: newVersion,
			timestamp: block.timestamp,
			previousVersionNumber: previousVersion,
			owner: msg.sender
		});
		doc.revokedVersions[newVersion] = false;

		emit VersionRegistered(documentId, msg.sender, newVersion, hashValue, previousVersion, block.timestamp);
	}

	function revokeLatestVersion(bytes32 documentId) external onlyDocumentOwner(documentId) {
		Document storage doc = documents[documentId];
		uint256 latestVersion = doc.latestVersion;

		if (latestVersion == 0) revert InvalidVersion();
		if (doc.revokedVersions[latestVersion]) revert VersionAlreadyRevoked();

		doc.revokedVersions[latestVersion] = true;

		emit VersionRevoked(documentId, msg.sender, latestVersion, block.timestamp);
	}

	function revokeVersion(bytes32 documentId, uint256 versionNumber) external onlyDocumentOwner(documentId) {
		Document storage doc = documents[documentId];
		if (versionNumber == 0 || versionNumber > doc.latestVersion) revert InvalidVersion();
		if (versionNumber != doc.latestVersion) revert NotLatestVersion();
		if (doc.revokedVersions[versionNumber]) revert VersionAlreadyRevoked();

		doc.revokedVersions[versionNumber] = true;

		emit VersionRevoked(documentId, msg.sender, versionNumber, block.timestamp);
	}

	function verifyDocumentHash(bytes32 documentId, uint256 versionNumber, bytes32 hashValue) external view returns (bool) {
		if (!authorizedVerifiers[msg.sender]) revert NotAuthorizedVerifier();
		if (!documents[documentId].exists) revert DocumentNotFound();
		if (versionNumber == 0 || versionNumber > documents[documentId].latestVersion) revert InvalidVersion();
		if (documents[documentId].revokedVersions[versionNumber]) return false;

		return documents[documentId].versions[versionNumber].hashValue == hashValue;
	}

	function isVersionRevoked(bytes32 documentId, uint256 versionNumber) external view returns (bool) {
		if (!documents[documentId].exists) revert DocumentNotFound();
		if (versionNumber == 0 || versionNumber > documents[documentId].latestVersion) revert InvalidVersion();

		return documents[documentId].revokedVersions[versionNumber];
	}

	function getDocumentOwner(bytes32 documentId) external view returns (address) {
		if (!documents[documentId].exists) revert DocumentNotFound();
		return documents[documentId].owner;
	}

	function getLatestVersionNumber(bytes32 documentId) external view returns (uint256) {
		if (!documents[documentId].exists) revert DocumentNotFound();
		return documents[documentId].latestVersion;
	}

	function getDocumentVersion(bytes32 documentId, uint256 versionNumber)
		external
		view
		returns (bytes32 hashValue, uint256 timestamp, uint256 previousVersionNumber, address owner)
	{
		if (!documents[documentId].exists) revert DocumentNotFound();
		if (versionNumber == 0 || versionNumber > documents[documentId].latestVersion) revert InvalidVersion();

		DocumentVersion storage version = documents[documentId].versions[versionNumber];
		return (version.hashValue, version.timestamp, version.previousVersionNumber, version.owner);
	}

	function versionExists(bytes32 documentId, uint256 versionNumber) external view returns (bool) {
		if (!documents[documentId].exists) {
			return false;
		}

		return versionNumber > 0 && versionNumber <= documents[documentId].latestVersion;
	}
}