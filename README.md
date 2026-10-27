# Collaborative Document Notarization

Blockchain-backed collaborative document notarization: parties register document hashes, create versions, and request approval from two designated signers. The project focuses on document integrity, versioning, and multi-party approval — not credential issuance.

## Technology Stack

- ASP.NET Core Web API (.NET 10, C#)
- Solidity smart contracts (`DocumentRegistry`, `ApprovalWorkflow`)
- Hardhat local network (Sepolia configurable)
- Nethereum for .NET ↔ Ethereum integration
- SQL Server + Entity Framework Core
- SHA-256 document hashing
- JWT bearer authentication
- OpenAPI documentation
- xUnit (.NET) and Hardhat/Chai (contracts)

## Repository Layout

```
Blockchain/                     ASP.NET Core Web API + Hardhat workspace
  Api/Extensions/               Claims helpers (user id, wallet address)
  Application/                  DTOs, abstractions, mapping, services
  Configuration/                Strongly-typed options
  Controllers/                  Auth, Documents, Approvals endpoints
  Domain/                       Entities and enums
  Infrastructure/               EF Core, hashing, storage, Nethereum
  contracts/                    Solidity contracts
  scripts/                      deploy.ts, seed-demo.ts
  test/                         Hardhat contract tests
tests/Blockchain.Tests/         .NET unit tests
```

## Prerequisites

- .NET 10 SDK
- Node.js 20+
- SQL Server or SQL Server LocalDB

## 1. Install Dependencies

```powershell
dotnet restore
cd Blockchain
npm install
```

## 2. Start the Local Blockchain

```powershell
cd Blockchain
npm run node
```

## 3. Compile, Test, and Deploy Contracts

```powershell
cd Blockchain
npm run build
npm test
npm run deploy:local
```

The deploy script prints both contract addresses and writes `Blockchain/deployments/local.json`.

## 4. Configure the API

Update `Blockchain/appsettings.json` (non-secret values):

```json
"Blockchain": {
  "RpcUrl": "http://127.0.0.1:8545",
  "ChainId": 31337,
  "DocumentRegistryContractAddress": "<from deploy output>",
  "ApprovalWorkflowContractAddress": "<from deploy output>"
}
```

Store secrets outside source control:

```powershell
cd Blockchain
dotnet user-secrets init
dotnet user-secrets set "Jwt:SigningKey" "<at-least-32-character-random-key>"
dotnet user-secrets set "Blockchain:RelayerPrivateKey" "<local-hardhat-test-key>"
```

For Hardhat secrets, copy `Blockchain/.env.example` to `Blockchain/.env` and fill in placeholders locally.

## 5. Run the API

```powershell
dotnet build
dotnet run --project Blockchain/Blockchain.csproj
```

EF Core migrations are applied automatically at startup. To create a migration:

```powershell
dotnet ef migrations add InitialCreate --project Blockchain/Blockchain.csproj
```

OpenAPI document (Development): `GET /openapi/v1.json`

## 6. Run All Tests

```powershell
dotnet test
cd Blockchain; npm test
```

## API Endpoints

### Auth (development only)
- `POST /api/auth/token` — issues a JWT containing the user id and wallet claim.

### Documents
- `POST /api/documents` — register a document (multipart: `Title`, `File`)
- `GET /api/documents`
- `GET /api/documents/{id}`
- `POST /api/documents/{id}/versions`
- `GET /api/documents/{id}/versions`
- `GET /api/documents/{id}/versions/{versionNumber}`
- `POST /api/documents/{id}/versions/{versionNumber}/verify`

### Approvals
- `POST /api/documents/{id}/versions/{versionNumber}/approvals`
- `POST /api/approvals/{approvalId}/decisions`
- `GET /api/approvals/{approvalId}`
- `GET /api/documents/{id}/approvals`

## Example Requests

Obtain a token:

```http
POST /api/auth/token
Content-Type: application/json

{ "userId": "owner-1", "walletAddress": "0x1111111111111111111111111111111111111111" }
```

Create an approval request with two approvers:

```http
POST /api/documents/{id}/versions/1/approvals
Authorization: Bearer <token>
Content-Type: application/json

{
  "approverOne": "0x1111111111111111111111111111111111111111",
  "approverTwo": "0x2222222222222222222222222222222222222222"
}
```

Sample response:

```json
{
  "id": "0f1c...",
  "onChainApprovalId": 1,
  "versionNumber": 1,
  "status": 0,
  "decisions": [
	{ "approverWalletAddress": "0x1111...", "status": 0, "decidedAt": null },
	{ "approverWalletAddress": "0x2222...", "status": 0, "decidedAt": null }
  ]
}
```

Submit a decision:

```http
POST /api/approvals/{approvalId}/decisions
Authorization: Bearer <approver-token>
Content-Type: application/json

{ "approved": true, "signedMessage": "<wallet-signature>" }
```

## Demonstration Scenario

Run the repeatable seed script against the local network:

```powershell
cd Blockchain
npm run seed:demo
```

It registers:

- Document A, B, C — each with Version 1 and Version 2 (six on-chain versions)
- Two distinct approver addresses per approval request

and demonstrates:

1. Document A, Version 1 — both approvers approve → `Approved`
2. Document A, Version 2 — one approves, one rejects → `Rejected`
3. Document B, Version 1 — a single approval submitted → `Pending`
4. Document C, Version 1 — unauthorized address cannot approve or reject

## Security Notes and Limitations

- Only hashes and non-sensitive metadata are stored on-chain; file contents stay in private local storage outside the web root.
- Uploaded hashes are always recomputed server-side; client-supplied hashes are never trusted.
- File size and extension are validated, and storage references are protected against path traversal.
- The blockchain is the source of truth for registrations and decisions; SQL Server is a metadata index.
- Versions are not reported as registered until the transaction receipt confirms success.
- `POST /api/auth/token` is a development convenience. A production deployment must replace it with a wallet signature challenge (sign-in with Ethereum) because an Ethereum address in a request is not proof of wallet ownership.
- `Blockchain:RelayerPrivateKey` is intended only for a local development chain. It must never be used to impersonate users or approvers in production; approver decisions should be signed by the approver's own wallet.
