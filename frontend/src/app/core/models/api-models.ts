export enum DocumentVersionStatus {
  PendingBlockchainRegistration = 0,
  RegisteredOnChain = 1,
  BlockchainRegistrationFailed = 2
}

export enum ApprovalRequestStatus {
  Pending = 0,
  Approved = 1,
  Rejected = 2
}

export enum ApprovalDecisionStatus {
  Pending = 0,
  Approved = 1,
  Rejected = 2
}

export interface DocumentVersionDto {
  id: string;
  documentId: string;
  versionNumber: number;
  previousVersionNumber: number | null;
  sha256Hash: string;
  originalFileName: string;
  fileSizeBytes: number;
  status: DocumentVersionStatus;
  createdAt: string;
}

export interface DocumentDto {
  id: string;
  externalDocumentId: string;
  title: string;
  ownerId: string;
  ownerWalletAddress: string;
  createdAt: string;
  versions: DocumentVersionDto[];
}

export interface ApprovalDecisionDto {
  approverWalletAddress: string;
  status: ApprovalDecisionStatus;
  decidedAt: string | null;
  transactionHash: string | null;
}

export interface ApprovalRequestDto {
  id: string;
  onChainApprovalId: number | null;
  documentId: string;
  documentVersionId: string;
  versionNumber: number;
  status: ApprovalRequestStatus;
  createdAt: string;
  decisions: ApprovalDecisionDto[];
}

export interface VerificationResultDto {
  documentId: string;
  versionNumber: number;
  computedHash: string;
  registeredHash: string;
  matchesDatabase: boolean;
  matchesBlockchain: boolean;
}

export interface CreateApprovalRequestPayload {
  approverOne: string;
  approverTwo: string;
}

export interface SubmitDecisionPayload {
  approved: boolean;
  signedMessage: string;
}

export interface TokenRequestPayload {
  userId: string;
  walletAddress: string;
}

export interface TokenResponse {
  accessToken: string;
  expiresInMinutes: number;
}
