import { expect } from "chai";
import { ethers } from "hardhat";
import { anyValue } from "@nomicfoundation/hardhat-chai-matchers/withArgs";
import type { Signer } from "ethers";
import type { ApprovalWorkflow } from "../typechain-types";

describe("Collaborative Document Notarization", () => {
  async function deployContracts() {
    const [owner, approverOne, approverTwo, unauthorized] = await ethers.getSigners();

    const registryFactory = await ethers.getContractFactory("DocumentRegistry");
    const registry = await registryFactory.deploy();
    await registry.waitForDeployment();

    const workflowFactory = await ethers.getContractFactory("ApprovalWorkflow");
    const workflow = await workflowFactory.deploy(await registry.getAddress());
    await workflow.waitForDeployment();

    return { owner, approverOne, approverTwo, unauthorized, registry, workflow };
  }

  async function createApproval(
    workflow: ApprovalWorkflow,
    requester: Signer,
    documentId: string,
    versionNumber: number,
    approverOne: string,
    approverTwo: string
  ): Promise<bigint> {
    const connectedWorkflow = workflow.connect(requester);
    const approvalId = await connectedWorkflow.createApprovalRequest.staticCall(
      documentId, versionNumber, approverOne, approverTwo
    );
    await expect(connectedWorkflow.createApprovalRequest(documentId, versionNumber, approverOne, approverTwo))
      .to.emit(workflow, "ApprovalRequestCreated")
      .withArgs(approvalId, documentId, versionNumber, await requester.getAddress(), approverOne, approverTwo, anyValue);
    return approvalId;
  }

  it("registers a document and first version", async () => {
    const { owner, registry } = await deployContracts();
    const documentId = ethers.keccak256(ethers.toUtf8Bytes("DOC-A"));
    const hash = ethers.sha256(ethers.toUtf8Bytes("doc-a-v1"));

    await expect(registry.connect(owner).registerDocument(documentId, hash)).to.not.be.reverted;

    const latest = await registry.getLatestVersionNumber(documentId);
    expect(latest).to.equal(1n);
  });

  it("registers second version and preserves first version", async () => {
    const { owner, registry } = await deployContracts();
    const documentId = ethers.keccak256(ethers.toUtf8Bytes("DOC-B"));
    const hashV1 = ethers.sha256(ethers.toUtf8Bytes("doc-b-v1"));
    const hashV2 = ethers.sha256(ethers.toUtf8Bytes("doc-b-v2"));

    await registry.connect(owner).registerDocument(documentId, hashV1);
    await registry.connect(owner).registerVersion(documentId, hashV2);

    const v1 = await registry.getDocumentVersion(documentId, 1);
    const v2 = await registry.getDocumentVersion(documentId, 2);

    expect(v1[0]).to.equal(hashV1);
    expect(v2[0]).to.equal(hashV2);
    expect(v2[2]).to.equal(1n);
  });

  it("rejects duplicate and invalid registrations", async () => {
    const { owner, registry } = await deployContracts();
    const documentId = ethers.keccak256(ethers.toUtf8Bytes("DOC-C"));
    const hash = ethers.sha256(ethers.toUtf8Bytes("doc-c-v1"));

    await registry.connect(owner).registerDocument(documentId, hash);

    await expect(registry.connect(owner).registerDocument(documentId, hash)).to.be.revertedWithCustomError(
      registry,
      "DocumentAlreadyExists"
    );

    await expect(registry.connect(owner).registerVersion(documentId, ethers.ZeroHash)).to.be.revertedWithCustomError(
      registry,
      "InvalidHash"
    );
  });

  it("supports approved, rejected, and pending workflows", async () => {
    const { owner, approverOne, approverTwo, registry, workflow } = await deployContracts();

    const docA = ethers.keccak256(ethers.toUtf8Bytes("Document-A"));
    const docB = ethers.keccak256(ethers.toUtf8Bytes("Document-B"));

    await registry.connect(owner).registerDocument(docA, ethers.sha256(ethers.toUtf8Bytes("A-v1")));
    await registry.connect(owner).registerVersion(docA, ethers.sha256(ethers.toUtf8Bytes("A-v2")));
    await registry.connect(owner).registerDocument(docB, ethers.sha256(ethers.toUtf8Bytes("B-v1")));

    const approvalA1 = await createApproval(workflow, owner, docA, 1, approverOne.address, approverTwo.address);
    const approvalA2 = await createApproval(workflow, owner, docA, 2, approverOne.address, approverTwo.address);
    const approvalB1 = await createApproval(workflow, owner, docB, 1, approverOne.address, approverTwo.address);

    await workflow.connect(approverOne).submitDecision(approvalA1, true);
    await workflow.connect(approverTwo).submitDecision(approvalA1, true);
    expect((await workflow.getApprovalRequest(approvalA1))[5]).to.equal(1n);

    await workflow.connect(approverOne).submitDecision(approvalA2, true);
    await workflow.connect(approverTwo).submitDecision(approvalA2, false);
    expect((await workflow.getApprovalRequest(approvalA2))[5]).to.equal(2n);

    await workflow.connect(approverOne).submitDecision(approvalB1, true);
    expect((await workflow.getApprovalRequest(approvalB1))[5]).to.equal(0n);
  });

  it("blocks unauthorized, duplicate, and late decisions", async () => {
    const { owner, approverOne, approverTwo, unauthorized, registry, workflow } = await deployContracts();
    const docC = ethers.keccak256(ethers.toUtf8Bytes("Document-C"));

    await registry.connect(owner).registerDocument(docC, ethers.sha256(ethers.toUtf8Bytes("C-v1")));
    const approvalC1 = await createApproval(workflow, owner, docC, 1, approverOne.address, approverTwo.address);

    await expect(workflow.connect(unauthorized).submitDecision(approvalC1, true)).to.be.revertedWithCustomError(
      workflow,
      "NotAssignedApprover"
    );

    await workflow.connect(approverOne).submitDecision(approvalC1, false);

    await expect(workflow.connect(approverOne).submitDecision(approvalC1, true)).to.be.revertedWithCustomError(
      workflow,
      "FinalizedRequest"
    );

    await expect(workflow.connect(approverTwo).submitDecision(approvalC1, true)).to.be.revertedWithCustomError(
      workflow,
      "FinalizedRequest"
    );
  });

  it("binds approval requests to exact document version", async () => {
    const { owner, approverOne, approverTwo, registry, workflow } = await deployContracts();
    const documentId = ethers.keccak256(ethers.toUtf8Bytes("DOC-VERSION-LINK"));

    await registry.connect(owner).registerDocument(documentId, ethers.sha256(ethers.toUtf8Bytes("v1")));
    await registry.connect(owner).registerVersion(documentId, ethers.sha256(ethers.toUtf8Bytes("v2")));

    const approvalId = await createApproval(workflow, owner, documentId, 2, approverOne.address, approverTwo.address);
    const request = await workflow.getApprovalRequest(approvalId);

    expect(request[0]).to.equal(documentId);
    expect(request[1]).to.equal(2n);
  });

  it("allows owner to revoke the latest version only", async () => {
    const { owner, registry } = await deployContracts();
    const documentId = ethers.keccak256(ethers.toUtf8Bytes("DOC-REVOKE-LATEST"));

    await registry.connect(owner).registerDocument(documentId, ethers.sha256(ethers.toUtf8Bytes("v1")));
    await registry.connect(owner).registerVersion(documentId, ethers.sha256(ethers.toUtf8Bytes("v2")));

    await expect(registry.connect(owner).revokeLatestVersion(documentId))
      .to.emit(registry, "VersionRevoked")
      .withArgs(documentId, owner.address, 2n, anyValue);

    expect(await registry.isVersionRevoked(documentId, 1)).to.equal(false);
    expect(await registry.isVersionRevoked(documentId, 2)).to.equal(true);
    expect(await registry.verifyDocumentHash(documentId, 2, ethers.sha256(ethers.toUtf8Bytes("v2")))).to.equal(false);
  });

  it("blocks non-owner latest-version revocation", async () => {
    const { owner, unauthorized, registry } = await deployContracts();
    const documentId = ethers.keccak256(ethers.toUtf8Bytes("DOC-REVOKE-AUTH"));

    await registry.connect(owner).registerDocument(documentId, ethers.sha256(ethers.toUtf8Bytes("v1")));

    await expect(registry.connect(unauthorized).revokeLatestVersion(documentId)).to.be.revertedWithCustomError(
      registry,
      "NotDocumentOwner"
    );
  });

  it("blocks revoking the same latest version twice", async () => {
    const { owner, registry } = await deployContracts();
    const documentId = ethers.keccak256(ethers.toUtf8Bytes("DOC-REVOKE-TWICE"));

    await registry.connect(owner).registerDocument(documentId, ethers.sha256(ethers.toUtf8Bytes("v1")));
    await registry.connect(owner).revokeLatestVersion(documentId);

    await expect(registry.connect(owner).revokeLatestVersion(documentId)).to.be.revertedWithCustomError(
      registry,
      "VersionAlreadyRevoked"
    );
  });

  it("blocks non-owner version registration", async () => {
    const { owner, unauthorized, registry } = await deployContracts();
    const documentId = ethers.keccak256(ethers.toUtf8Bytes("DOC-OWNER-CHECK"));

    await registry.connect(owner).registerDocument(documentId, ethers.sha256(ethers.toUtf8Bytes("v1")));

    await expect(
      registry.connect(unauthorized).registerVersion(documentId, ethers.sha256(ethers.toUtf8Bytes("v2")))
    ).to.be.revertedWithCustomError(registry, "NotDocumentOwner");
  });

  it("restricts verifier authorization updates to admin", async () => {
    const { unauthorized, registry } = await deployContracts();

    await expect(registry.connect(unauthorized).setAuthorizedVerifier(unauthorized.address, true)).to.be.revertedWithCustomError(
      registry,
      "NotAdmin"
    );
  });

  it("blocks hash verification from unauthorized verifier", async () => {
    const { owner, unauthorized, registry } = await deployContracts();
    const documentId = ethers.keccak256(ethers.toUtf8Bytes("DOC-VERIFY-AUTH"));
    const hash = ethers.sha256(ethers.toUtf8Bytes("verify-auth-v1"));

    await registry.connect(owner).registerDocument(documentId, hash);

    await expect(registry.connect(unauthorized).verifyDocumentHash(documentId, 1, hash)).to.be.revertedWithCustomError(
      registry,
      "NotAuthorizedVerifier"
    );
  });

  it("allows admin to authorize a verifier who can then verify hashes", async () => {
    const { owner, unauthorized, registry } = await deployContracts();
    const documentId = ethers.keccak256(ethers.toUtf8Bytes("DOC-VERIFY-GRANT"));
    const hash = ethers.sha256(ethers.toUtf8Bytes("verify-grant-v1"));

    await registry.connect(owner).registerDocument(documentId, hash);
    await registry.connect(owner).setAuthorizedVerifier(unauthorized.address, true);

    expect(await registry.connect(unauthorized).verifyDocumentHash(documentId, 1, hash)).to.equal(true);
  });

  it("rejects approval request with duplicate approver addresses", async () => {
    const { owner, approverOne, registry, workflow } = await deployContracts();
    const documentId = ethers.keccak256(ethers.toUtf8Bytes("DOC-DUP-APPROVER"));

    await registry.connect(owner).registerDocument(documentId, ethers.sha256(ethers.toUtf8Bytes("v1")));

    await expect(
      workflow
        .connect(owner)
        .createApprovalRequest(documentId, 1, approverOne.address, approverOne.address)
    ).to.be.revertedWithCustomError(workflow, "InvalidApprovers");
  });

  it("rejects approval request for a non-existing version", async () => {
    const { owner, approverOne, approverTwo, registry, workflow } = await deployContracts();
    const documentId = ethers.keccak256(ethers.toUtf8Bytes("DOC-BAD-VERSION"));

    await registry.connect(owner).registerDocument(documentId, ethers.sha256(ethers.toUtf8Bytes("v1")));

    await expect(
      workflow
        .connect(owner)
        .createApprovalRequest(documentId, 99, approverOne.address, approverTwo.address)
    ).to.be.revertedWithCustomError(workflow, "InvalidDocumentVersion");
  });

  it("blocks non-owner unauthorized requester from creating approval request", async () => {
    const { owner, unauthorized, approverOne, approverTwo, registry, workflow } = await deployContracts();
    const documentId = ethers.keccak256(ethers.toUtf8Bytes("DOC-REQUESTER-AUTH"));

    await registry.connect(owner).registerDocument(documentId, ethers.sha256(ethers.toUtf8Bytes("v1")));

    await expect(
      workflow
        .connect(unauthorized)
        .createApprovalRequest(documentId, 1, approverOne.address, approverTwo.address)
    ).to.be.revertedWithCustomError(workflow, "UnauthorizedRequester");
  });

  it("blocks decisions for unknown approval id", async () => {
    const { approverOne, workflow } = await deployContracts();

    await expect(workflow.connect(approverOne).submitDecision(9999, true)).to.be.revertedWithCustomError(
      workflow,
      "ApprovalNotFound"
    );
  });

  it("rejects an empty initial hash without registering a document", async () => {
    const { registry } = await deployContracts();
    const documentId = ethers.id("DOC-EMPTY-HASH");

    await expect(registry.registerDocument(documentId, ethers.ZeroHash))
      .to.be.revertedWithCustomError(registry, "InvalidHash");
    expect(await registry.versionExists(documentId, 1)).to.equal(false);
    await expect(registry.getDocumentOwner(documentId)).to.be.revertedWithCustomError(registry, "DocumentNotFound");
  });

  it("emits registration metadata and stores the original owner", async () => {
    const { approverOne, registry } = await deployContracts();
    const documentId = ethers.id("DOC-REGISTRATION-EVENT");
    const hash = ethers.sha256(ethers.toUtf8Bytes("original"));

    await expect(registry.connect(approverOne).registerDocument(documentId, hash))
      .to.emit(registry, "DocumentRegistered")
      .withArgs(documentId, approverOne.address, 1, hash, anyValue);

    expect(await registry.getDocumentOwner(documentId)).to.equal(approverOne.address);
    const version = await registry.getDocumentVersion(documentId, 1);
    expect(version.hashValue).to.equal(hash);
    expect(version.previousVersionNumber).to.equal(0n);
    expect(version.owner).to.equal(approverOne.address);
    expect(version.timestamp).to.be.greaterThan(0n);
  });

  it("rejects version registration for an unknown document", async () => {
    const { registry } = await deployContracts();

    await expect(registry.registerVersion(ethers.id("MISSING"), ethers.id("hash")))
      .to.be.revertedWithCustomError(registry, "DocumentNotFound");
  });

  for (const versionNumber of [0, 2]) {
    it(`rejects out-of-range version ${versionNumber} for reads, verification, and revocation`, async () => {
      const { registry } = await deployContracts();
      const documentId = ethers.id("DOC-VERSION-BOUNDS");
      const hash = ethers.id("hash");
      await registry.registerDocument(documentId, hash);

      expect(await registry.versionExists(documentId, versionNumber)).to.equal(false);
      await expect(registry.getDocumentVersion(documentId, versionNumber))
        .to.be.revertedWithCustomError(registry, "InvalidVersion");
      await expect(registry.verifyDocumentHash(documentId, versionNumber, hash))
        .to.be.revertedWithCustomError(registry, "InvalidVersion");
      await expect(registry.isVersionRevoked(documentId, versionNumber))
        .to.be.revertedWithCustomError(registry, "InvalidVersion");
      await expect(registry.revokeVersion(documentId, versionNumber))
        .to.be.revertedWithCustomError(registry, "InvalidVersion");
    });
  }

  it("returns false for a mismatched hash and true for the stored hash", async () => {
    const { registry } = await deployContracts();
    const documentId = ethers.id("DOC-HASH-MATCH");
    const hash = ethers.id("original");
    await registry.registerDocument(documentId, hash);

    expect(await registry.verifyDocumentHash(documentId, 1, ethers.id("modified"))).to.equal(false);
    expect(await registry.verifyDocumentHash(documentId, 1, hash)).to.equal(true);
  });

  it("removes verifier access after the admin withdraws authorization", async () => {
    const { unauthorized, registry } = await deployContracts();
    const documentId = ethers.id("DOC-VERIFIER-WITHDRAWAL");
    const hash = ethers.id("hash");
    await registry.registerDocument(documentId, hash);
    await registry.setAuthorizedVerifier(unauthorized.address, true);
    expect(await registry.connect(unauthorized).verifyDocumentHash(documentId, 1, hash)).to.equal(true);

    await expect(registry.setAuthorizedVerifier(unauthorized.address, false))
      .to.emit(registry, "VerifierAuthorizationUpdated")
      .withArgs(unauthorized.address, false);
    expect(await registry.authorizedVerifiers(unauthorized.address)).to.equal(false);
    await expect(registry.connect(unauthorized).verifyDocumentHash(documentId, 1, hash))
      .to.be.revertedWithCustomError(registry, "NotAuthorizedVerifier");
  });

  it("prevents explicit revocation of a historical version", async () => {
    const { registry } = await deployContracts();
    const documentId = ethers.id("DOC-HISTORICAL-REVOCATION");
    await registry.registerDocument(documentId, ethers.id("v1"));
    await registry.registerVersion(documentId, ethers.id("v2"));

    await expect(registry.revokeVersion(documentId, 1)).to.be.revertedWithCustomError(registry, "NotLatestVersion");
    expect(await registry.isVersionRevoked(documentId, 1)).to.equal(false);
    expect(await registry.isVersionRevoked(documentId, 2)).to.equal(false);
  });

  it("supports explicit latest-version revocation but rejects repeats", async () => {
    const { owner, registry } = await deployContracts();
    const documentId = ethers.id("DOC-EXPLICIT-REVOCATION");
    const hash = ethers.id("v1");
    await registry.registerDocument(documentId, hash);

    await expect(registry.revokeVersion(documentId, 1))
      .to.emit(registry, "VersionRevoked")
      .withArgs(documentId, owner.address, 1, anyValue);
    expect(await registry.isVersionRevoked(documentId, 1)).to.equal(true);
    expect(await registry.verifyDocumentHash(documentId, 1, hash)).to.equal(false);
    await expect(registry.revokeVersion(documentId, 1))
      .to.be.revertedWithCustomError(registry, "VersionAlreadyRevoked");
  });

  it("registers a valid successor while preserving a revoked version", async () => {
    const { owner, registry } = await deployContracts();
    const documentId = ethers.id("DOC-AFTER-REVOCATION");
    const hashV1 = ethers.id("v1");
    const hashV2 = ethers.id("v2");
    await registry.registerDocument(documentId, hashV1);
    await registry.revokeLatestVersion(documentId);

    await expect(registry.registerVersion(documentId, hashV2))
      .to.emit(registry, "VersionRegistered")
      .withArgs(documentId, owner.address, 2, hashV2, 1, anyValue);
    expect(await registry.getLatestVersionNumber(documentId)).to.equal(2n);
    expect((await registry.getDocumentVersion(documentId, 2)).previousVersionNumber).to.equal(1n);
    expect((await registry.getDocumentVersion(documentId, 1)).hashValue).to.equal(hashV1);
    expect(await registry.verifyDocumentHash(documentId, 1, hashV1)).to.equal(false);
    expect(await registry.verifyDocumentHash(documentId, 2, hashV2)).to.equal(true);
  });

  it("rejects a second vote while the request is still pending", async () => {
    const { owner, approverOne, approverTwo, registry, workflow } = await deployContracts();
    const documentId = ethers.id("DOC-DUPLICATE-PENDING-VOTE");
    await registry.registerDocument(documentId, ethers.id("v1"));
    const approvalId = await createApproval(workflow, owner, documentId, 1, approverOne.address, approverTwo.address);
    await workflow.connect(approverOne).submitDecision(approvalId, true);

    await expect(workflow.connect(approverOne).submitDecision(approvalId, false))
      .to.be.revertedWithCustomError(workflow, "AlreadyVoted");
    expect((await workflow.getApprovalRequest(approvalId)).status).to.equal(0n);
    const decision = await workflow.getDecision(approvalId, approverOne.address);
    expect(decision.hasVoted).to.equal(true);
    expect(decision.approved).to.equal(true);
    expect((await workflow.getDecision(approvalId, approverTwo.address)).hasVoted).to.equal(false);
  });

  it("restricts requester authorization updates to the workflow admin", async () => {
    const { unauthorized, workflow } = await deployContracts();

    await expect(workflow.connect(unauthorized).setAuthorizedRequester(unauthorized.address, true))
      .to.be.revertedWithCustomError(workflow, "NotAdmin");
    expect(await workflow.authorizedRequesters(unauthorized.address)).to.equal(false);
  });

  it("grants and withdraws delegated requester access without changing document ownership", async () => {
    const { owner, unauthorized, approverOne, approverTwo, registry, workflow } = await deployContracts();
    const documentId = ethers.id("DOC-DELEGATED-REQUESTER");
    await registry.registerDocument(documentId, ethers.id("v1"));
    await workflow.setAuthorizedRequester(unauthorized.address, true);

    const approvalId = await createApproval(workflow, unauthorized, documentId, 1, approverOne.address, approverTwo.address);
    expect((await workflow.getApprovalRequest(approvalId)).requester).to.equal(unauthorized.address);
    expect(await registry.getDocumentOwner(documentId)).to.equal(owner.address);

    await workflow.setAuthorizedRequester(unauthorized.address, false);
    await expect(workflow.connect(unauthorized).createApprovalRequest(documentId, 1, approverOne.address, approverTwo.address))
      .to.be.revertedWithCustomError(workflow, "UnauthorizedRequester");
    await createApproval(workflow, owner, documentId, 1, approverOne.address, approverTwo.address);
  });

  for (const zeroAddressPosition of ["first", "second"]) {
    it(`rejects the zero address as the ${zeroAddressPosition} approver`, async () => {
      const { approverOne, registry, workflow } = await deployContracts();
      const documentId = ethers.id("DOC-ZERO-APPROVER");
      await registry.registerDocument(documentId, ethers.id("v1"));
      const first = zeroAddressPosition === "first" ? ethers.ZeroAddress : approverOne.address;
      const second = zeroAddressPosition === "second" ? ethers.ZeroAddress : approverOne.address;

      await expect(workflow.createApprovalRequest(documentId, 1, first, second))
        .to.be.revertedWithCustomError(workflow, "InvalidApprovers");
    });
  }

  it("rejects approval creation for an unknown document", async () => {
    const { approverOne, approverTwo, workflow } = await deployContracts();

    await expect(workflow.createApprovalRequest(ethers.id("MISSING"), 1, approverOne.address, approverTwo.address))
      .to.be.revertedWithCustomError(workflow, "InvalidDocumentVersion");
  });

  it("emits a decision with its exact timestamp and finalizes when the second approver votes first", async () => {
    const { owner, approverOne, approverTwo, registry, workflow } = await deployContracts();
    const documentId = ethers.id("DOC-REVERSE-VOTING-ORDER");
    await registry.registerDocument(documentId, ethers.id("v1"));
    const approvalId = await createApproval(workflow, owner, documentId, 1, approverOne.address, approverTwo.address);
    expect(await workflow.getDecision(approvalId, approverTwo.address)).to.deep.equal([false, false, 0n]);

    const tx = await workflow.connect(approverTwo).submitDecision(approvalId, true);
    const receipt = await tx.wait();
    if (!receipt) throw new Error("Decision transaction was not mined.");
    const block = await ethers.provider.getBlock(receipt.blockNumber);
    if (!block) throw new Error("Decision block was not found.");

    await expect(tx).to.emit(workflow, "ApprovalDecisionSubmitted")
      .withArgs(approvalId, approverTwo.address, true, block.timestamp);
    expect(await workflow.getDecision(approvalId, approverTwo.address))
      .to.deep.equal([true, true, BigInt(block.timestamp)]);
    expect((await workflow.getApprovalRequest(approvalId)).status).to.equal(0n);

    await workflow.connect(approverOne).submitDecision(approvalId, true);
    expect((await workflow.getApprovalRequest(approvalId)).status).to.equal(1n);
    await expect(workflow.connect(approverTwo).submitDecision(approvalId, false))
      .to.be.revertedWithCustomError(workflow, "FinalizedRequest");
  });
});