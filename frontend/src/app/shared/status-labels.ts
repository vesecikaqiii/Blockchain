import {
  ApprovalDecisionStatus,
  ApprovalRequestStatus,
  DocumentVersionStatus
} from '../core/models/api-models';

export function approvalStatusLabel(status: ApprovalRequestStatus): string {
  switch (status) {
    case ApprovalRequestStatus.Approved:
      return 'Approved';
    case ApprovalRequestStatus.Rejected:
      return 'Rejected';
    default:
      return 'Pending';
  }
}

export function decisionStatusLabel(status: ApprovalDecisionStatus): string {
  switch (status) {
    case ApprovalDecisionStatus.Approved:
      return 'Approved';
    case ApprovalDecisionStatus.Rejected:
      return 'Rejected';
    default:
      return 'Awaiting decision';
  }
}

export function versionStatusLabel(status: DocumentVersionStatus): string {
  switch (status) {
    case DocumentVersionStatus.RegisteredOnChain:
      return 'Registered on-chain';
    case DocumentVersionStatus.Revoked:
      return 'Revoked';
    case DocumentVersionStatus.BlockchainRegistrationFailed:
      return 'Blockchain registration failed';
    default:
      return 'Pending blockchain registration';
  }
}

export function badgeClassForStatus(label: string): string {
  const normalized = label.toLowerCase();
  if (normalized.includes('approved') || normalized.includes('registered on-chain')) {
    return 'badge badge-success';
  }
  if (normalized.includes('rejected') || normalized.includes('failed')) {
    return 'badge badge-danger';
  }
  if (normalized.includes('pending') || normalized.includes('awaiting')) {
    return 'badge badge-warning';
  }
  return 'badge badge-neutral';
}
