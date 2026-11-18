import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AlertComponent } from '../../shared/components/alert.component';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog.component';
import { LoadingIndicatorComponent } from '../../shared/components/loading-indicator.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge.component';
import { ApprovalService } from '../../core/services/approval.service';
import { AuthService } from '../../core/services/auth.service';
import {
  ApprovalDecisionDto,
  ApprovalDecisionStatus,
  ApprovalRequestDto,
  ApprovalRequestStatus
} from '../../core/models/api-models';
import { approvalStatusLabel, decisionStatusLabel } from '../../shared/status-labels';
import { extractErrorMessage } from '../../core/interceptors/error.interceptor';

@Component({
  selector: 'app-approval-details-page',
  standalone: true,
  imports: [
    DatePipe,
    RouterLink,
    AlertComponent,
    ConfirmDialogComponent,
    LoadingIndicatorComponent,
    StatusBadgeComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-alert type="error" [message]="error()"></app-alert>

      @if (loading()) {
        <app-loading-indicator message="Loading approval request…"></app-loading-indicator>
      } @else if (approval(); as request) {
        <div class="page-header">
          <div>
            <h1>Approval request</h1>
            <p class="hash">{{ request.id }}</p>
          </div>
          <a
            class="btn-secondary"
            [routerLink]="['/documents', request.documentId]"
            style="text-decoration:none"
          >
            Back to document
          </a>
        </div>

        <section class="card">
          <h2>Summary</h2>
          <dl class="definition-list">
            <dt>Status</dt>
            <dd><app-status-badge [label]="statusLabel(request.status)"></app-status-badge></dd>
            <dt>Document</dt>
            <dd>
              <a [routerLink]="['/documents', request.documentId]">Open document</a>
              <div class="hash">{{ request.documentId }}</div>
            </dd>
            <dt>Version</dt>
            <dd>v{{ request.versionNumber }} ({{ request.documentVersionId }})</dd>
            <dt>Created</dt>
            <dd>{{ request.createdAt | date: 'medium' }}</dd>
            <dt>On-chain approval id</dt>
            <dd>
              {{
                request.onChainApprovalId !== null && request.onChainApprovalId !== undefined
                  ? request.onChainApprovalId
                  : 'Not returned by the backend'
              }}
            </dd>
          </dl>
        </section>

        <section class="card">
          <h2>Approvers</h2>
          <div class="table-wrapper">
            <table>
              <caption class="visually-hidden">Approver decisions</caption>
              <thead>
                <tr>
                  <th scope="col">Approver wallet</th>
                  <th scope="col">Decision</th>
                  <th scope="col">Decided at</th>
                  <th scope="col">Transaction hash</th>
                </tr>
              </thead>
              <tbody>
                @for (decision of request.decisions; track decision.approverWalletAddress) {
                  <tr>
                    <td class="hash">
                      {{ decision.approverWalletAddress }}
                      @if (isCurrentUser(decision)) {
                        <span class="badge badge-neutral">You</span>
                      }
                    </td>
                    <td>
                      <app-status-badge [label]="decisionLabel(decision.status)"></app-status-badge>
                    </td>
                    <td>{{ decision.decidedAt ? (decision.decidedAt | date: 'medium') : '—' }}</td>
                    <td class="hash">
                      {{ decision.transactionHash ? decision.transactionHash : 'Not available' }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>

        <section class="card">
          <h2>Submit your decision</h2>
          <app-alert type="error" [message]="decisionError()"></app-alert>
          <app-alert type="success" [message]="decisionSuccess()"></app-alert>

          @if (!isAssignedApprover()) {
            <app-alert
              type="info"
              message="Your signed-in wallet address is not one of the two designated approvers for this request. The backend will reject a decision from this account."
            ></app-alert>
          } @else if (request.status !== 0) {
            <app-alert
              type="info"
              message="This request is already finalized, so no further decisions are accepted."
            ></app-alert>
          } @else if (hasAlreadyDecided()) {
            <app-alert
              type="info"
              message="You have already submitted a decision for this request."
            ></app-alert>
          }

          <p class="hint">
            Decisions are sent to <code>POST /api/approvals/&#123;approvalId&#125;/decisions</code>.
            The backend derives the approver wallet address from your JWT. The
            <code>signedMessage</code> field is required by the API contract but is not a
            cryptographic wallet signature in this development build; no private key is used in the
            browser.
          </p>

          @if (submitting()) {
            <app-loading-indicator message="Submitting decision…"></app-loading-indicator>
          }

          <div class="btn-row">
            <button
              type="button"
              class="btn-primary"
              [disabled]="!canDecide() || submitting()"
              (click)="ask(true)"
            >
              Approve
            </button>
            <button
              type="button"
              class="btn-danger"
              [disabled]="!canDecide() || submitting()"
              (click)="ask(false)"
            >
              Reject
            </button>
          </div>
        </section>
      }
    </div>

    <app-confirm-dialog
      [open]="confirmOpen()"
      [title]="pendingApproval() ? 'Approve this version?' : 'Reject this version?'"
      [message]="
        pendingApproval()
          ? 'Your approval will be recorded by the backend and submitted to the approval workflow contract.'
          : 'Your rejection will be recorded by the backend and submitted to the approval workflow contract.'
      "
      [confirmLabel]="pendingApproval() ? 'Approve' : 'Reject'"
      (confirmed)="submitDecision()"
      (cancelled)="confirmOpen.set(false)"
    ></app-confirm-dialog>
  `,
  styles: [
    `
      code {
        font-family: 'Cascadia Mono', Consolas, monospace;
      }
    `
  ]
})
export class ApprovalDetailsPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly approvalService = inject(ApprovalService);
  private readonly auth = inject(AuthService);

  private readonly approvalId = this.route.snapshot.paramMap.get('id') ?? '';

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly approval = signal<ApprovalRequestDto | null>(null);
  protected readonly submitting = signal(false);
  protected readonly decisionError = signal<string | null>(null);
  protected readonly decisionSuccess = signal<string | null>(null);
  protected readonly confirmOpen = signal(false);
  protected readonly pendingApproval = signal(true);

  protected readonly statusLabel = approvalStatusLabel;
  protected readonly decisionLabel = decisionStatusLabel;

  constructor() {
    this.load();
  }

  protected isCurrentUser(decision: ApprovalDecisionDto): boolean {
    const wallet = this.auth.currentUser()?.walletAddress ?? '';
    return decision.approverWalletAddress.toLowerCase() === wallet.toLowerCase();
  }

  protected isAssignedApprover(): boolean {
    return (this.approval()?.decisions ?? []).some(decision => this.isCurrentUser(decision));
  }

  protected hasAlreadyDecided(): boolean {
    return (this.approval()?.decisions ?? []).some(
      decision => this.isCurrentUser(decision) && decision.status !== ApprovalDecisionStatus.Pending
    );
  }

  protected canDecide(): boolean {
    const request = this.approval();
    return (
      request !== null &&
      request.status === ApprovalRequestStatus.Pending &&
      this.isAssignedApprover() &&
      !this.hasAlreadyDecided()
    );
  }

  protected ask(approved: boolean): void {
    this.pendingApproval.set(approved);
    this.decisionError.set(null);
    this.decisionSuccess.set(null);
    this.confirmOpen.set(true);
  }

  protected submitDecision(): void {
    this.confirmOpen.set(false);
    this.submitting.set(true);

    const approved = this.pendingApproval();
    this.approvalService
      .submitDecision(this.approvalId, {
        approved,
        signedMessage: `approval:${this.approvalId}:${approved ? 'approve' : 'reject'}`
      })
      .subscribe({
        next: updated => {
          this.submitting.set(false);
          this.approval.set(updated);
          this.decisionSuccess.set(
            `The backend recorded your ${approved ? 'approval' : 'rejection'}. Request status: ${approvalStatusLabel(updated.status)}.`
          );
        },
        error: (err: unknown) => {
          this.submitting.set(false);
          this.decisionError.set(extractErrorMessage(err));
        }
      });
  }

  private load(): void {
    this.loading.set(true);
    this.approvalService.getApproval(this.approvalId).subscribe({
      next: approval => {
        this.approval.set(approval);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(extractErrorMessage(err));
        this.loading.set(false);
      }
    });
  }
}
