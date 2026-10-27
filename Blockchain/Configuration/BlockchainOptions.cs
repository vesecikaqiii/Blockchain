namespace Blockchain.Configuration;

public class BlockchainOptions
{
    public const string SectionName = "Blockchain";

    public string RpcUrl { get; set; } = string.Empty;

    public long ChainId { get; set; }

    public string DocumentRegistryContractAddress { get; set; } = string.Empty;

    public string ApprovalWorkflowContractAddress { get; set; } = string.Empty;

    public string DocumentRegistryAbiPath { get; set; } = string.Empty;

    public string ApprovalWorkflowAbiPath { get; set; } = string.Empty;
}