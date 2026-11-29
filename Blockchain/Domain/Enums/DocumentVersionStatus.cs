namespace Blockchain.Domain.Enums;

public enum DocumentVersionStatus
{
    PendingBlockchainRegistration = 0,
    RegisteredOnChain = 1,
    BlockchainRegistrationFailed = 2,
    Revoked = 3
}