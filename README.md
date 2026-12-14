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
frontend/                       Angular single-page application
  src/app/core/                 Models, API services, interceptors, guard
  src/app/features/             Auth, dashboard, documents, approvals pages
  src/app/shared/               Reusable UI components and helpers
  src/environments/             Backend API URL configuration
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
cd ../frontend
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
It checks successful receipts, deployed bytecode, and the workflow's registry link. Metadata includes
transaction hashes and block numbers. `npm run deploy:hardhat` uses an ephemeral chain and writes
`deployments/hardhat.json` instead; it does not overwrite local or Sepolia deployment records.

### Sepolia deployment and evidence

**Evidence status:** deployment has been smoke-tested on Hardhat. No public Sepolia deployment or
video is claimed here yet. The steps below require your own testnet RPC endpoint and a funded wallet;
local transaction hashes are not Sepolia evidence.

From the `Blockchain` directory:

```powershell
Copy-Item .env.example .env
```

If `.env` already exists, edit it instead of overwriting it. Set `SEPOLIA_RPC_URL` to a Sepolia
endpoint and `DEPLOYER_PRIVATE_KEY` to a **dedicated testnet-only** wallet funded with Sepolia ETH.
Never reuse the public Hardhat keys or a wallet holding real assets. Keep `.env`, private keys,
provider API keys, and API user secrets out of screenshots, recordings, and commits.

```powershell
npm run build
npm test
npx tsc --noEmit
npm run deploy:sepolia
```

The network is pinned to chain ID **11155111**. The script checks the signer and gas balance before
deploying, waits for **two confirmations per contract**, and writes `deployments/sepolia.json` only
after both deployments succeed. It records the deployer, contract addresses, transaction hashes,
block numbers/hashes, and public Etherscan links. A failed second deployment may still leave the first
contract on-chain: use its printed transaction hash to inspect it before spending gas on a retry.
Deployment records are gitignored; keep a copy locally and publish only their public evidence.

Optionally set `ETHERSCAN_API_KEY` in `.env` and verify the source code:

```powershell
$deployment = Get-Content .\deployments\sepolia.json -Raw | ConvertFrom-Json
npm run verify:sepolia -- $deployment.documentRegistry
npm run verify:sepolia -- $deployment.approvalWorkflow $deployment.documentRegistry
```

The registry has no constructor arguments; the workflow takes the registry address. Source
verification is separate from transaction confirmation and can be retried without redeploying.

For an end-to-end Sepolia demo, configure the API via user secrets (from `Blockchain`):

```powershell
$deployment = Get-Content .\deployments\sepolia.json -Raw | ConvertFrom-Json
dotnet user-secrets set "Blockchain:RpcUrl" "<your-sepolia-rpc-url>"
dotnet user-secrets set "Blockchain:ChainId" "11155111"
dotnet user-secrets set "Blockchain:DocumentRegistryContractAddress" $deployment.documentRegistry
dotnet user-secrets set "Blockchain:ApprovalWorkflowContractAddress" $deployment.approvalWorkflow
dotnet user-secrets set "Blockchain:RelayerPrivateKey" "<dedicated-sepolia-deployer-key>"
```

Use the deployer's address as the relayer: it is the initial authorized verifier/requester. Other
relayers must be explicitly authorized by the contract admin. Never relay user approval votes.
Configure the frontend environment used by your build with the same workflow address and
`chainId: 11155111`, `chainIdHex: '0xaa36a7'`, `chainName: 'Sepolia'`, a **public browser-safe** RPC URL,
and `blockExplorerUrl: 'https://sepolia.etherscan.io'`; update `blockchainNetwork` as well. Use
`environment.ts` for `npm start` or `environment.production.ts` for the production build. Do not put
private provider credentials in either frontend file. Switch MetaMask to Sepolia and use two separate
testnet approver wallets funded for gas, not the imported local demo accounts. The development token
endpoint is still a local demo convenience, not production authentication.

Before presentation, replace the evidence status above with actual public links only after checking:

- Both `evidence.*.transactionUrl` links show **Success** on Sepolia Etherscan and match the recorded
  contract addresses, block numbers, and deployer.
- Both `evidence.*.contractUrl` pages contain deployed bytecode (and verified source if you ran verification).
- Add those four public links to this README. Do not paste the RPC URL or private key.
- In the video, show the Sepolia network, both contracts, and a real registration/approval transaction
  with its successful receipt; add the video's link here. Never substitute local-chain output.

## 4. Configure the API

Local-only chain settings live in `Blockchain/appsettings.Development.json`, which is **gitignored**.
Copy the committed template and fill in the addresses printed by `npm run deploy:local`:

```powershell
Copy-Item Blockchain/appsettings.Development.json.sample Blockchain/appsettings.Development.json
```

```json
"Blockchain": {
  "RpcUrl": "http://127.0.0.1:8545",
  "ChainId": 31337,
  "DocumentRegistryContractAddress": "<from deploy output>",
  "ApprovalWorkflowContractAddress": "<from deploy output>"
}
```

The committed `Blockchain/appsettings.json` intentionally ships empty chain values so no
environment-specific address is ever checked in.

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

## 6. Run the Angular Frontend

The Angular single-page application lives in `frontend/` and talks to the ASP.NET Core API over
HTTP. It contains no mock data: every screen calls the real endpoints documented below.

```powershell
cd frontend
npm install
npm start
```

The development server runs at `http://localhost:4200`. Keep the API running in a separate
terminal (`dotnet run --project Blockchain/Blockchain.csproj`).

### Backend URL configuration

The API base URL is defined in `frontend/src/environments/environment.ts`:

```ts
export const environment = {
  production: false,
  apiBaseUrl: 'http://localhost:5231',
  blockchainNetwork: 'Hardhat local network (chainId 31337)'
};
```

Change `apiBaseUrl` if the API listens on another port (see
`Blockchain/Properties/launchSettings.json`). Production builds use
`frontend/src/environments/environment.production.ts` through the `fileReplacements` entry in
`frontend/angular.json`.

The API allows the Angular origin through the `AngularDevClient` CORS policy. Adjust
`Cors:AllowedOrigins` in `Blockchain/appsettings.json` if you serve the frontend from a different
origin.

### Frontend build and tests

```powershell
cd frontend
npm run build
npm test
```

### Using the application

1. Open `http://localhost:4200` and sign in on the **Sign in** page with a user id and an Ethereum
   wallet address. This calls the development-only `POST /api/auth/token` endpoint. The returned
   JWT is kept in `sessionStorage` and attached by an HTTP interceptor.
   The token does **not** prove ownership of the wallet address and no private key is ever entered
   or stored in the browser.
2. **Dashboard** shows document, version and approval totals plus recent activity, all computed
   from live API responses.
3. **Documents** lists every document with search and status filtering.
4. **Register** uploads a file and title to `POST /api/documents`. The document id, SHA-256 hash and
   blockchain registration status are shown only after the backend confirms the operation.
5. **Document details** shows the full version history (version number, SHA-256, previous version,
   timestamp and on-chain status), lets you upload a new version, verify a file against a
   registered hash, and create an approval request for a specific version.
6. **Approvals** aggregates approval requests for all documents (the API exposes approvals per
   document only). **Approval details** shows both designated approvers, their decisions,
   timestamps, blockchain transaction hashes when the backend returns them, and lets an assigned
   approver approve or reject. The buttons are disabled when the signed-in wallet is not an
   assigned approver, already decided, or the request is finalized; an unauthorized attempt from
   another account returns a clear error from the backend.

Document contents always stay off-chain in backend storage; only SHA-256 hashes and approval
records are submitted to the blockchain, and no transaction hash is displayed unless the API
returns one.

## 7. Run All Tests

```powershell
dotnet test
cd Blockchain; npm test
cd ../frontend; npm test -- --watch=false --browsers=ChromeHeadless
```

Verified results for this update: **34 Solidity tests** (above the 20-test target) and **24 .NET tests**.
The Angular suite is unchanged and is not included in these counts.

Contract tests cover registration/version integrity, zero and out-of-range inputs, owner/admin access,
verifier and delegated-requester authorization changes, latest-only revocation, successor versions,
invalid approvers, duplicate votes while pending, finalized requests, both voting orders, exact-version
binding, and emitted event metadata.

### .NET dependency compatibility

`Nethereum.Web3` is pinned to **7.1.0**, whose JSON-RPC client supports the .NET 10 logging dependency
without the old upper bound that caused NU1608. `Microsoft.Bcl.Cryptography` is pinned to **10.0.16**
to address GHSA-jhxf-6qff-p2jg rather than suppressing NU1903. The existing patched
`System.Security.Cryptography.Pkcs` reference is retained. Verify the resolved graph and tests with:

```powershell
dotnet restore
dotnet test tests\Blockchain.Tests\Blockchain.Tests.csproj -warnaserror:NU1608,NU1902,NU1903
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
- `POST /api/documents/{id}/versions/latest/revoke` — owner-only revocation of the current latest version
- `POST /api/documents/{id}/versions/{versionNumber}/verify`

### Approvals
- `POST /api/documents/{id}/versions/{versionNumber}/approvals`
- `POST /api/approvals/{approvalId}/decisions/confirm` — synchronizes the database with a decision already signed in the approver's wallet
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

Synchronize a decision after signing it in MetaMask:

```http
POST /api/approvals/{approvalId}/decisions/confirm
Authorization: Bearer <approver-token>
Content-Type: application/json

{ "transactionHash": "0x<64-hex-characters>" }
```

The backend accepts nothing but the hash. It re-reads the transaction from the configured chain and
only updates SQL when the receipt succeeded, the transaction targeted the configured approval
contract, it emitted `ApprovalDecisionSubmitted`, the sender equals the event approver, the event
approval id matches the request's `OnChainApprovalId`, the sender is a designated approver, the
on-chain document version matches, and the hash has not already been recorded for another decision.
Re-posting the same hash is idempotent, so a failed synchronization can be retried safely.

Revoke the latest version (owner only):

```http
POST /api/documents/{id}/versions/latest/revoke
Authorization: Bearer <owner-token>
```

This operation revokes only the latest document version. Historical versions remain intact and visible in
version history.

## MetaMask Setup for the Local Hardhat Chain

Approval decisions are signed in the browser so the contract sees the approver as `msg.sender`.
The backend relayer is never used for user votes.

### Add the network

1. Install the MetaMask browser extension.
2. Open **Settings → Networks → Add network → Add a network manually**.
3. Enter:
   - Network name: `Hardhat Local`
   - New RPC URL: `http://127.0.0.1:8545`
   - Chain ID: `31337`
   - Currency symbol: `ETH`
4. Save and select the network. The approval page also offers a **Switch network** button that calls
   `wallet_switchEthereumChain` / `wallet_addEthereumChain` for you.

### Import the two designated development approvers

`npx hardhat node` prints twenty funded accounts with their private keys at startup. These keys are
deterministic local test keys for chain 31337 only — never reuse them on any public network and
never commit them.

1. Start the node and copy the private keys of **Account #1** and **Account #2** from the terminal
   output (Account #0 is reserved for the backend relayer).
2. In MetaMask choose **Account menu → Add account or hardware wallet → Import account**, paste the
   key for Account #1, and repeat for Account #2.
3. Use those two addresses as `approverOne` and `approverTwo` when creating an approval request.
4. Switch between the imported accounts in MetaMask to cast each of the two votes. Changing the
   account ends the current UI session so a vote is never signed under a stale identity.

Because the keys are only read from your terminal and pasted into MetaMask, they never enter this
repository, the API configuration, or the Angular application.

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

The four scenarios are demonstrated end to end in the Angular UI with MetaMask:

1. **Approved** — open the approval for Document A v1, connect MetaMask as approver one, click
   **Approve**, confirm in MetaMask, wait for the receipt and the automatic synchronization; repeat
   as approver two. The request becomes `Approved`.
2. **Rejected** — for Document A v2, approver one approves and approver two clicks **Reject**. The
   request becomes `Rejected`.
3. **Pending** — for Document B v1, only approver one votes. The request stays `Pending` and the
   second approver's row still shows `Pending`.
4. **Unauthorized** — for Document C v1, connect any account that is not one of the two designated
   approvers. The Approve and Reject buttons stay disabled and the page explains that the connected
   wallet is not a designated approver. If such a transaction is forced outside the UI, the contract
   reverts and the confirmation endpoint refuses to update the database.

Additional states shown by the UI: a rejected MetaMask prompt, a wrong network with switch
instructions, a reverted transaction, and a successful transaction whose database synchronization
failed — the latter offers **Retry synchronization** with the same transaction hash instead of
asking for a second vote.

## Security Notes and Limitations

- Only hashes and non-sensitive metadata are stored on-chain; file contents stay in private local storage outside the web root.
- Uploaded hashes are always recomputed server-side; client-supplied hashes are never trusted.
- File size and extension are validated, and storage references are protected against path traversal.
- The blockchain is the source of truth for registrations and decisions; SQL Server is a metadata index.
- Versions are not reported as registered until the transaction receipt confirms success.
- The Angular frontend uses the development-only `POST /api/auth/token` endpoint. The resulting JWT
  carries the wallet address you type in, so it identifies a claimed address but does **not** prove
  Ethereum wallet ownership. No private key is entered, stored, or used in the browser.
- Approval decisions are signed client-side in MetaMask and sent directly to `ApprovalWorkflow`, so
  the contract enforces `msg.sender` being a designated approver. The backend relayer never submits
  user votes; it is used only for document/version registration and approval-request creation.
- `POST /api/approvals/{approvalId}/decisions/confirm` accepts only a transaction hash. The approver
  address, decision and resulting status are derived from verified on-chain evidence, never from the
  client or the JWT.
- Synchronization is idempotent and replay-safe: a hash already recorded for another decision is
  rejected, re-posting the same hash returns the stored state, and concurrent attempts resolve to a
  single stored decision.
- The UI separates **blockchain confirmation** from **database synchronization** and offers a retry
  that reuses the confirmed transaction hash, so a sync failure never leads to a second vote.
- The private key never enters the browser application: all signing happens inside MetaMask.
- The frontend never fabricates blockchain data: transaction hashes and on-chain identifiers are
  displayed only when the API returns them, and success messages appear only after a confirmed
  backend response.
- There is no global approvals endpoint, so the approvals list is aggregated client-side from
  `GET /api/documents` and `GET /api/documents/{id}/approvals`.
- `POST /api/auth/token` is a development convenience. A production deployment must replace it with a wallet signature challenge (sign-in with Ethereum) because an Ethereum address in a request is not proof of wallet ownership.
- `Blockchain:RelayerPrivateKey` is intended only for a local development chain. It must never be used to impersonate users or approvers in production; approver decisions should be signed by the approver's own wallet.
