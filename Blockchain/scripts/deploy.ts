import { ethers, network } from "hardhat";
import type { BaseContract } from "ethers";
import fs from "fs";
import path from "path";

async function main(): Promise<void> {
  const isSepolia = network.name === "sepolia";
  if (isSepolia && (!process.env.SEPOLIA_RPC_URL || !process.env.DEPLOYER_PRIVATE_KEY)) {
    throw new Error("Sepolia deployment requires SEPOLIA_RPC_URL and DEPLOYER_PRIVATE_KEY in .env or the environment.");
  }

  const chainId = (await ethers.provider.getNetwork()).chainId;
  if (isSepolia && chainId !== 11155111n) {
    throw new Error(`Expected Sepolia chain ID 11155111, received ${chainId}.`);
  }

  const [deployer] = await ethers.getSigners();
  if (!deployer) throw new Error("No deployment signer is configured.");
  if (await ethers.provider.getBalance(deployer.address) === 0n) {
    throw new Error(`Deployer ${deployer.address} has no ETH for gas on ${network.name}.`);
  }

  const confirmations = isSepolia ? 2 : 1;
  async function confirmDeployment(contract: BaseContract, name: string) {
    const tx = contract.deploymentTransaction();
    if (!tx) throw new Error(`${name} has no deployment transaction.`);
    console.log(`${name} deployment transaction:`, tx.hash);
    if (isSepolia) console.log(`https://sepolia.etherscan.io/tx/${tx.hash}`);

    const receipt = await tx.wait(confirmations);
    if (!receipt || receipt.status !== 1) throw new Error(`${name} deployment did not succeed.`);
    const address = await contract.getAddress();
    if (await ethers.provider.getCode(address) === "0x") {
      throw new Error(`${name} has no deployed bytecode at ${address}.`);
    }

    return {
      transactionHash: receipt.hash,
      blockNumber: receipt.blockNumber,
      blockHash: receipt.blockHash,
      ...(isSepolia ? {
        transactionUrl: `https://sepolia.etherscan.io/tx/${receipt.hash}`,
        contractUrl: `https://sepolia.etherscan.io/address/${address}`
      } : {})
    };
  }

  const registryFactory = await ethers.getContractFactory("DocumentRegistry");
  const registry = await registryFactory.deploy();
  const registryEvidence = await confirmDeployment(registry, "DocumentRegistry");

  const workflowFactory = await ethers.getContractFactory("ApprovalWorkflow");
  const workflow = await workflowFactory.deploy(await registry.getAddress());
  const workflowEvidence = await confirmDeployment(workflow, "ApprovalWorkflow");
  if (await workflow.documentRegistry() !== await registry.getAddress()) {
    throw new Error("ApprovalWorkflow is not linked to the deployed DocumentRegistry.");
  }

  const deployment = {
    network: network.name,
    chainId: chainId.toString(),
    deployer: deployer.address,
    confirmations,
    documentRegistry: await registry.getAddress(),
    approvalWorkflow: await workflow.getAddress(),
    evidence: {
      documentRegistry: registryEvidence,
      approvalWorkflow: workflowEvidence
    }
  };

  const outputDir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(outputDir, { recursive: true });
  const filename = network.name === "localhost" ? "local" : network.name;
  const outputFile = path.join(outputDir, `${filename}.json`);
  fs.writeFileSync(outputFile, JSON.stringify(deployment, null, 2));

  console.log("DocumentRegistry:", deployment.documentRegistry);
  console.log("ApprovalWorkflow:", deployment.approvalWorkflow);
  console.log("Saved confirmed deployment metadata to", outputFile);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});