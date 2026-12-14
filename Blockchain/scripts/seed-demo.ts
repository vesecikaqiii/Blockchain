import { ethers } from "hardhat";
import crypto from "crypto";

function sha256ToBytes32(value: string): string {
  const hash = crypto.createHash("sha256").update(value).digest("hex");
  return `0x${hash}`;
}

async function main(): Promise<void> {
  const [owner, approverOne, approverTwo, unauthorized] = await ethers.getSigners();

  const registryFactory = await ethers.getContractFactory("DocumentRegistry");
  const registry = await registryFactory.deploy();
  await registry.waitForDeployment();

  const workflowFactory = await ethers.getContractFactory("ApprovalWorkflow");
  const workflow = await workflowFactory.deploy(await registry.getAddress());
  await workflow.waitForDeployment();

  const documentA = ethers.keccak256(ethers.toUtf8Bytes("Document-A"));
  const documentB = ethers.keccak256(ethers.toUtf8Bytes("Document-B"));
  const documentC = ethers.keccak256(ethers.toUtf8Bytes("Document-C"));

  await registry.connect(owner).registerDocument(documentA, sha256ToBytes32("Document-A-v1"));
  await registry.connect(owner).registerVersion(documentA, sha256ToBytes32("Document-A-v2"));

  await registry.connect(owner).registerDocument(documentB, sha256ToBytes32("Document-B-v1"));
  await registry.connect(owner).registerVersion(documentB, sha256ToBytes32("Document-B-v2"));

  await registry.connect(owner).registerDocument(documentC, sha256ToBytes32("Document-C-v1"));
  await registry.connect(owner).registerVersion(documentC, sha256ToBytes32("Document-C-v2"));

  const createApproval = async (documentId: string, versionNumber: number): Promise<bigint> => {
    const approvalId = await workflow.createApprovalRequest.staticCall(
      documentId, versionNumber, approverOne.address, approverTwo.address
    );
    const tx = await workflow.createApprovalRequest(documentId, versionNumber, approverOne.address, approverTwo.address);
    const receipt = await tx.wait();
    if (!receipt || receipt.status !== 1) throw new Error("Demo approval request was not confirmed.");
    return approvalId;
  };

  const aV1Id = await createApproval(documentA, 1);
  const aV2Id = await createApproval(documentA, 2);
  const bV1Id = await createApproval(documentB, 1);
  const cV1Id = await createApproval(documentC, 1);

  await workflow.connect(approverOne).submitDecision(aV1Id, true);
  await workflow.connect(approverTwo).submitDecision(aV1Id, true);

  await workflow.connect(approverOne).submitDecision(aV2Id, true);
  await workflow.connect(approverTwo).submitDecision(aV2Id, false);

  await workflow.connect(approverOne).submitDecision(bV1Id, true);

  try {
    await workflow.connect(unauthorized).submitDecision(cV1Id, true);
  } catch {
    console.log("Unauthorized decision for Document C Version 1 rejected as expected.");
  }

  console.log("Demo seeded successfully.");
  console.log(`Document A v1 approvalId: ${aV1Id}`);
  console.log(`Document A v2 approvalId: ${aV2Id}`);
  console.log(`Document B v1 approvalId: ${bV1Id}`);
  console.log(`Document C v1 approvalId: ${cV1Id}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});