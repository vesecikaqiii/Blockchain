import { expect } from "chai";
import { ethers } from "hardhat";
import { anyValue } from "@nomicfoundation/hardhat-chai-matchers/withArgs";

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
    workflow: any,
    requester: any,
    documentId: string,
    versionNumber: number,
    approverOne: string,
    approverTwo: string
  ): Promise<bigint> {
    const tx = await workflow
      .connect(requester)
      .createApprovalRequest(documentId, versionNumber, approverOne, approverTwo);
    const receipt = await tx.wait();
    const log = receipt?.logs.find((x: any) => x.fragment?.name === "ApprovalRequestCreated");
    return log?.args?.approvalId;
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

  it("rejects approval request creation from an unauthorized requester", async () => {
    const { owner, approverOne, approverTwo, unauthorized, registry, workflow } = await deployContracts();
    const documentId = ethers.keccak256(ethers.toUtf8Bytes("DOC-UNAUTHORIZED-REQUESTER"));

    await registry.connect(owner).registerDocument(documentId, ethers.sha256(ethers.toUtf8Bytes("v1")));

    await expect(
      workflow
        .connect(unauthorized)
        .createApprovalRequest(documentId, 1, approverOne.address, approverTwo.address)
    ).to.be.revertedWithCustomError(workflow, "UnauthorizedRequester");
  });

  it("rejects invalid approvers in approval request", async () => {
    const { owner, approverOne, registry, workflow } = await deployContracts();
    const documentId = ethers.keccak256(ethers.toUtf8Bytes("DOC-INVALID-APPROVERS"));

    await registry.connect(owner).registerDocument(documentId, ethers.sha256(ethers.toUtf8Bytes("v1")));

    await expect(
      workflow.connect(owner).createApprovalRequest(documentId, 1, approverOne.address, approverOne.address)
    ).to.be.revertedWithCustomError(workflow, "InvalidApprovers");

    await expect(
      workflow.connect(owner).createApprovalRequest(documentId, 1, ethers.ZeroAddress, approverOne.address)
    ).to.be.revertedWithCustomError(workflow, "InvalidApprovers");
  });

  it("rejects approval requests for versions that do not exist", async () => {
    const { owner, approverOne, approverTwo, registry, workflow } = await deployContracts();
    const documentId = ethers.keccak256(ethers.toUtf8Bytes("DOC-MISSING-VERSION"));

    await registry.connect(owner).registerDocument(documentId, ethers.sha256(ethers.toUtf8Bytes("v1")));

    await expect(
      workflow.connect(owner).createApprovalRequest(documentId, 2, approverOne.address, approverTwo.address)
    ).to.be.revertedWithCustomError(workflow, "InvalidDocumentVersion");
  });

  it("rejects voting on approvals that do not exist", async () => {
    const { approverOne, workflow } = await deployContracts();

    await expect(workflow.connect(approverOne).submitDecision(999n, true)).to.be.revertedWithCustomError(
      workflow,
      "ApprovalNotFound"
    );
  });

  it("rejects duplicate vote from same approver while request is pending", async () => {
    const { owner, approverOne, approverTwo, registry, workflow } = await deployContracts();
    const documentId = ethers.keccak256(ethers.toUtf8Bytes("DOC-DUPLICATE-VOTE"));

    await registry.connect(owner).registerDocument(documentId, ethers.sha256(ethers.toUtf8Bytes("v1")));
    const approvalId = await createApproval(workflow, owner, documentId, 1, approverOne.address, approverTwo.address);

    await workflow.connect(approverOne).submitDecision(approvalId, true);

    await expect(workflow.connect(approverOne).submitDecision(approvalId, true)).to.be.revertedWithCustomError(
      workflow,
      "AlreadyVoted"
    );
  });

  it("blocks non-latest version revocation through revokeVersion", async () => {
    const { owner, registry } = await deployContracts();
    const documentId = ethers.keccak256(ethers.toUtf8Bytes("DOC-REVOKE-NON-LATEST"));

    await registry.connect(owner).registerDocument(documentId, ethers.sha256(ethers.toUtf8Bytes("v1")));
    await registry.connect(owner).registerVersion(documentId, ethers.sha256(ethers.toUtf8Bytes("v2")));

    await expect(registry.connect(owner).revokeVersion(documentId, 1)).to.be.revertedWithCustomError(
      registry,
      "NotLatestVersion"
    );
  });

  it("keeps earlier versions verifiable after latest version is revoked", async () => {
    const { owner, registry } = await deployContracts();
    const documentId = ethers.keccak256(ethers.toUtf8Bytes("DOC-VERIFY-OLDER-AFTER-REVOKE"));
    const hashV1 = ethers.sha256(ethers.toUtf8Bytes("v1"));
    const hashV2 = ethers.sha256(ethers.toUtf8Bytes("v2"));

    await registry.connect(owner).registerDocument(documentId, hashV1);
    await registry.connect(owner).registerVersion(documentId, hashV2);
    await registry.connect(owner).revokeLatestVersion(documentId);

    expect(await registry.verifyDocumentHash(documentId, 1, hashV1)).to.equal(true);
    expect(await registry.verifyDocumentHash(documentId, 2, hashV2)).to.equal(false);
  });

  it("rejects verifyDocumentHash calls from unauthorized verifiers", async () => {
    const { owner, unauthorized, registry } = await deployContracts();
    const documentId = ethers.keccak256(ethers.toUtf8Bytes("DOC-UNAUTHORIZED-VERIFY"));
    const hash = ethers.sha256(ethers.toUtf8Bytes("v1"));

    await registry.connect(owner).registerDocument(documentId, hash);

    await expect(registry.connect(unauthorized).verifyDocumentHash(documentId, 1, hash)).to.be.revertedWithCustomError(
      registry,
      "NotAuthorizedVerifier"
    );
  });
});