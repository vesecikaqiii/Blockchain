using System.Numerics;
using Nethereum.ABI.FunctionEncoding.Attributes;
using Nethereum.Contracts;

namespace Blockchain.Infrastructure.Blockchain;

[Function("registerDocument")]
public class RegisterDocumentFunction : FunctionMessage
{
    [Parameter("bytes32", "documentId", 1)]
    public byte[] DocumentId { get; set; } = [];

    [Parameter("bytes32", "hashValue", 2)]
    public byte[] HashValue { get; set; } = [];
}

[Function("revokeLatestVersion")]
public class RevokeLatestVersionFunction : FunctionMessage
{
    [Parameter("bytes32", "documentId", 1)]
    public byte[] DocumentId { get; set; } = [];
}

[Function("registerVersion")]
public class RegisterVersionFunction : FunctionMessage
{
    [Parameter("bytes32", "documentId", 1)]
    public byte[] DocumentId { get; set; } = [];

    [Parameter("bytes32", "hashValue", 2)]
    public byte[] HashValue { get; set; } = [];
}

[Function("verifyDocumentHash", "bool")]
public class VerifyDocumentHashFunction : FunctionMessage
{
    [Parameter("bytes32", "documentId", 1)]
    public byte[] DocumentId { get; set; } = [];

    [Parameter("uint256", "versionNumber", 2)]
    public BigInteger VersionNumber { get; set; }

    [Parameter("bytes32", "hashValue", 3)]
    public byte[] HashValue { get; set; } = [];
}

[Function("getDocumentVersion")]
public class GetDocumentVersionFunction : FunctionMessage
{
    [Parameter("bytes32", "documentId", 1)]
    public byte[] DocumentId { get; set; } = [];

    [Parameter("uint256", "versionNumber", 2)]
    public BigInteger VersionNumber { get; set; }
}

[FunctionOutput]
public class GetDocumentVersionOutput : IFunctionOutputDTO
{
    [Parameter("bytes32", "hashValue", 1)]
    public byte[] HashValue { get; set; } = [];

    [Parameter("uint256", "timestamp", 2)]
    public BigInteger Timestamp { get; set; }

    [Parameter("uint256", "previousVersionNumber", 3)]
    public BigInteger PreviousVersionNumber { get; set; }

    [Parameter("address", "owner", 4)]
    public string Owner { get; set; } = string.Empty;
}

[Function("createApprovalRequest", "uint256")]
public class CreateApprovalRequestFunction : FunctionMessage
{
    [Parameter("bytes32", "documentId", 1)]
    public byte[] DocumentId { get; set; } = [];

    [Parameter("uint256", "versionNumber", 2)]
    public BigInteger VersionNumber { get; set; }

    [Parameter("address", "approverOne", 3)]
    public string ApproverOne { get; set; } = string.Empty;

    [Parameter("address", "approverTwo", 4)]
    public string ApproverTwo { get; set; } = string.Empty;
}

[Function("getApprovalRequest")]
public class GetApprovalRequestFunction : FunctionMessage
{
    [Parameter("uint256", "approvalId", 1)]
    public BigInteger ApprovalId { get; set; }
}

[FunctionOutput]
public class GetApprovalRequestOutput : IFunctionOutputDTO
{
    [Parameter("bytes32", "documentId", 1)]
    public byte[] DocumentId { get; set; } = [];

    [Parameter("uint256", "versionNumber", 2)]
    public BigInteger VersionNumber { get; set; }

    [Parameter("address", "requester", 3)]
    public string Requester { get; set; } = string.Empty;

    [Parameter("address", "approverOne", 4)]
    public string ApproverOne { get; set; } = string.Empty;

    [Parameter("address", "approverTwo", 5)]
    public string ApproverTwo { get; set; } = string.Empty;

    [Parameter("uint8", "status", 6)]
    public byte Status { get; set; }

    [Parameter("uint256", "createdAt", 7)]
    public BigInteger CreatedAt { get; set; }
}

[Event("ApprovalRequestCreated")]
public class ApprovalRequestCreatedEventDto : IEventDTO
{
    [Parameter("uint256", "approvalId", 1, true)]
    public BigInteger ApprovalId { get; set; }

    [Parameter("bytes32", "documentId", 2, true)]
    public byte[] DocumentId { get; set; } = [];

    [Parameter("uint256", "versionNumber", 3, true)]
    public BigInteger VersionNumber { get; set; }

    [Parameter("address", "requester", 4, false)]
    public string Requester { get; set; } = string.Empty;

    [Parameter("address", "approverOne", 5, false)]
    public string ApproverOne { get; set; } = string.Empty;

    [Parameter("address", "approverTwo", 6, false)]
    public string ApproverTwo { get; set; } = string.Empty;

    [Parameter("uint256", "timestamp", 7, false)]
    public BigInteger Timestamp { get; set; }
}

[Event("ApprovalDecisionSubmitted")]
public class ApprovalDecisionSubmittedEventDto : IEventDTO
{
    [Parameter("uint256", "approvalId", 1, true)]
    public BigInteger ApprovalId { get; set; }

    [Parameter("address", "approver", 2, true)]
    public string Approver { get; set; } = string.Empty;

    [Parameter("bool", "approved", 3, false)]
    public bool Approved { get; set; }

    [Parameter("uint256", "timestamp", 4, false)]
    public BigInteger Timestamp { get; set; }
}
