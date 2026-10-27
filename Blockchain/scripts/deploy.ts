import { ethers } from "hardhat";
import fs from "fs";
import path from "path";

async function main(): Promise<void> {
  const registryFactory = await ethers.getContractFactory("DocumentRegistry");
  const registry = await registryFactory.deploy();
  await registry.waitForDeployment();

  const workflowFactory = await ethers.getContractFactory("ApprovalWorkflow");
  const workflow = await workflowFactory.deploy(await registry.getAddress());
  await workflow.waitForDeployment();

  const deployment = {
    chainId: (await ethers.provider.getNetwork()).chainId.toString(),
    documentRegistry: await registry.getAddress(),
    approvalWorkflow: await workflow.getAddress()
  };

  const outputDir = path.join(__dirname, "..", "deployments");
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const outputFile = path.join(outputDir, "local.json");
  fs.writeFileSync(outputFile, JSON.stringify(deployment, null, 2));

  console.log("DocumentRegistry:", deployment.documentRegistry);
  console.log("ApprovalWorkflow:", deployment.approvalWorkflow);
  console.log("Saved deployment metadata to", outputFile);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});