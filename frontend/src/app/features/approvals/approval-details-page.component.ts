import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AlertComponent } from '../../shared/components/alert.component';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog.component';
import { LoadingIndicatorComponent } from '../../shared/components/loading-indicator.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge.component';
import { ApprovalService } from '../../core/services/approval.service';
import { AuthService } from '../../core/services/auth.service';
import { WalletError, WalletService } from '../../core/services/wallet.service';
import { environment } from '../../../environments/environment';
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
          <app-alert type="info" [message]="walletNotice()"></app-alert>

          @if (!walletInstalled()) {
            <app-alert
              type="error"
              message="MetaMask was not detected. Install the MetaMask browser extension to sign approval decisions."
            ></app-alert>
            <p class="hint">
              If the decision transaction was already submitted from another wallet tool, paste its
              transaction hash below to synchronize this request.
            </p>
            <div class="field">
              <label for="transactionHash">Existing decision transaction hash</label>
              <input
                id="transactionHash"
                type="text"
                placeholder="0x..."
                [value]="manualTransactionHash()"
                (input)="manualTransactionHash.set($any($event.target).value)"
              />
            </div>
            <div class="btn-row">
              <button
                type="button"
                class="btn-primary"
                [disabled]="!canSyncManualHash() || submitting()"
                (click)="synchronizeExistingTransaction()"
              >
                Synchronize transaction
              </button>
            </div>
          } @else if (!wallet.connected()) {
            <p class="hint">
              Approval decisions are signed in your own wallet and sent straight to the approval
              workflow contract, so the contract sees you as <code>msg.sender</code>. Connect
              MetaMask to continue. Your private key never leaves the extension.
            </p>
            <div class="btn-row">
              <button type="button" class="btn-primary" (click)="connectWallet()">
                Connect MetaMask
              </button>
            </div>
          } @else {
            <dl class="definition-list">
              <dt>Connected wallet</dt>
              <dd class="hash">{{ wallet.account() }}</dd>
              <dt>Network</dt>
              <dd>
                {{ wallet.chainId() }}
                @if (!wallet.onExpectedNetwork()) {
                  <span class="badge badge-neutral">Expected {{ wallet.expectedChainId }}</span>
                }
              </dd>
            </dl>

            @if (!wallet.onExpectedNetwork()) {
              <app-alert type="error" [message]="networkInstructions()"></app-alert>
              <div class="btn-row">
                <button type="button" class="btn-secondary" (click)="switchNetwork()">
                  Switch to {{ wallet.expectedChainName }}
                </button>
              </div>
            } @else if (!isConnectedApprover()) {
              <app-alert
                type="info"
                message="The connected wallet is not one of the two designated approvers for this on-chain request. Switch to an approver account in MetaMask."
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
          }

          @if (transactionHash(); as hash) {
            <dl class="definition-list">
              <dt>Blockchain confirmation</dt>
              <dd>
                Confirmed on chain
                <div class="hash">{{ hash }}</div>
                @if (explorerUrl(); as url) {
                  <a [href]="url" target="_blank" rel="noopener">Open in block explorer</a>
                } @else {
                  <div class="hint">
                    No block explorer is configured for this network. Inspect the transaction with
                    <code>npx hardhat --network localhost</code> or your local node logs.
                  </div>
                }
              </dd>
              <dt>Database synchronization</dt>
              <dd>{{ synchronized() ? 'Completed' : 'Not completed yet' }}</dd>
            </dl>
          }

          @if (!synchronized() && transactionHash()) {
            <app-alert
              type="info"
              message="Your vote is already recorded on the blockchain. Do not vote again — retry the synchronization with the same transaction hash."
            ></app-alert>
            <div class="btn-row">
              <button type="button" class="btn-primary" [disabled]="submitting()" (click)="retrySync()">
                Retry synchronization
              </button>
            </div>
          }

          @if (submitting()) {
            <app-loading-indicator [message]="progressMessage()"></app-loading-indicator>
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
          ? 'MetaMask will ask you to sign a submitDecision transaction recording your approval on-chain.'
          : 'MetaMask will ask you to sign a submitDecision transaction recording your rejection on-chain.'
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
  protected readonly wallet = inject(WalletService);

  private readonly approvalId = this.route.snapshot.paramMap.get('id') ?? '';

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly approval = signal<ApprovalRequestDto | null>(null);
  protected readonly submitting = signal(false);
  protected readonly progressMessage = signal('Working…');
  protected readonly decisionError = signal<string | null>(null);
  protected readonly decisionSuccess = signal<string | null>(null);
  protected readonly walletNotice = signal<string | null>(null);
  protected readonly confirmOpen = signal(false);
  protected readonly pendingApproval = signal(true);
  protected readonly transactionHash = signal<string | null>(null);
  protected readonly synchronized = signal(false);
  protected readonly onChainApprovers = signal<string[]>([]);
  protected readonly manualTransactionHash = signal('');

  protected readonly statusLabel = approvalStatusLabel;
  protected readonly decisionLabel = decisionStatusLabel;

  constructor() {
    this.wallet.onAccountChanged(() => {
      // A different account invalidates the current decision session.
      this.wallet.disconnect();
      this.auth.logout();
      this.walletNotice.set('The MetaMask account changed, so the session was ended. Sign in and reconnect to continue.');
      this.transactionHash.set(null);
      this.synchronized.set(false);
    });

    this.load();
  }

  protected canSyncManualHash(): boolean {
    const hash = this.manualTransactionHash().trim();
    return /^0x[a-fA-F0-9]{64}$/.test(hash);
  }

  protected async synchronizeExistingTransaction(): Promise<void> {
    if (!this.canSyncManualHash() || this.submitting()) {
      return;
    }

    const hash = this.manualTransactionHash().trim().toLowerCase();

    this.decisionError.set(null);
    this.decisionSuccess.set(null);
    this.submitting.set(true);

    try {
      this.transactionHash.set(hash);
      await this.synchronize(hash);
    } finally {
      this.submitting.set(false);
    }
  }

  protected walletInstalled(): boolean {
    return this.wallet.isMetaMaskInstalled();
  }

  protected networkInstructions(): string {
    return this.wallet.networkSwitchInstructions();
  }

  protected explorerUrl(): string | null {
    const base = environment.chain.blockExplorerUrl;
    const hash = this.transactionHash();
    return base && hash ? `${base}/tx/${hash}` : null;
  }

  protected isCurrentUser(decision: ApprovalDecisionDto): boolean {
    const wallet = this.wallet.account() ?? this.auth.currentUser()?.walletAddress ?? '';
    return decision.approverWalletAddress.toLowerCase() === wallet.toLowerCase();
  }

  /** True only when the wallet actually connected in MetaMask is a designated on-chain approver. */
  protected isConnectedApprover(): boolean {
    const account = this.wallet.account();
    if (!account) {
      return false;
    }

    const approvers = this.onChainApprovers();
    if (approvers.length > 0) {
      return approvers.includes(account);
    }

    return (this.approval()?.decisions ?? []).some(
      decision => decision.approverWalletAddress.toLowerCase() === account
    );
  }

  protected hasAlreadyDecided(): boolean {
    const account = this.wallet.account();
    return (this.approval()?.decisions ?? []).some(
      decision =>
        decision.approverWalletAddress.toLowerCase() === account &&
        decision.status !== ApprovalDecisionStatus.Pending
    );
  }

  protected canDecide(): boolean {
    const request = this.approval();
    return (
      request !== null &&
      request.status === ApprovalRequestStatus.Pending &&
      this.wallet.connected() &&
      this.wallet.onExpectedNetwork() &&
      this.isConnectedApprover() &&
      !this.hasAlreadyDecided() &&
      this.transactionHash() === null
    );
  }

  protected async connectWallet(): Promise<void> {
    this.decisionError.set(null);
    try {
      await this.wallet.connect();
      await this.wallet.ensureExpectedNetwork();
      await this.loadOnChainApprovers();
    } catch (err: unknown) {
      this.decisionError.set(this.walletMessage(err));
    }
  }

  protected async switchNetwork(): Promise<void> {
    this.decisionError.set(null);
    try {
      await this.wallet.ensureExpectedNetwork();
      await this.loadOnChainApprovers();
    } catch (err: unknown) {
      this.decisionError.set(this.walletMessage(err));
    }
  }

  protected ask(approved: boolean): void {
    this.pendingApproval.set(approved);
    this.decisionError.set(null);
    this.decisionSuccess.set(null);
    this.confirmOpen.set(true);
  }

  protected async submitDecision(): Promise<void> {
    this.confirmOpen.set(false);

    const onChainId = this.approval()?.onChainApprovalId;
    if (onChainId === null || onChainId === undefined) {
      this.decisionError.set('This approval request has no on-chain id, so it cannot be voted on.');
      return;
    }

    if (this.submitting()) {
      return;
    }

    this.submitting.set(true);
    this.progressMessage.set('Waiting for MetaMask and the transaction receipt…');

    try {
      const hash = await this.wallet.submitDecision(onChainId, this.pendingApproval());
      this.transactionHash.set(hash);
      this.decisionSuccess.set(`The blockchain confirmed your decision in transaction ${hash}.`);
      await this.synchronize(hash);
    } catch (err: unknown) {
      this.decisionError.set(this.walletMessage(err));
    } finally {
      this.submitting.set(false);
    }
  }

  /** Re-runs synchronization with the already confirmed transaction hash; never re-votes. */
  protected async retrySync(): Promise<void> {
    const hash = this.transactionHash();
    if (!hash || this.submitting()) {
      return;
    }

    this.submitting.set(true);
    try {
      await this.synchronize(hash);
    } finally {
      this.submitting.set(false);
    }
  }

  private async synchronize(transactionHash: string): Promise<void> {
    this.progressMessage.set('Synchronizing the database with the confirmed transaction…');

    try {
      const updated = await firstValueFrom(
        this.approvalService.confirmDecision(this.approvalId, { transactionHash })
      );

      this.approval.set(updated);
      this.synchronized.set(true);
      this.decisionError.set(null);
      this.decisionSuccess.set(
        `Blockchain confirmed and database synchronized. Request status: ${approvalStatusLabel(updated.status)}.`
      );
    } catch (err: unknown) {
      this.synchronized.set(false);
      this.decisionError.set(
        `Your vote is confirmed on-chain but the database synchronization failed: ${extractErrorMessage(err)}`
      );
    }
  }

  private async loadOnChainApprovers(): Promise<void> {
    const onChainId = this.approval()?.onChainApprovalId;
    if (onChainId === null || onChainId === undefined) {
      return;
    }

    try {
      const request = await this.wallet.getApprovalRequest(onChainId);
      this.onChainApprovers.set([request.approverOne, request.approverTwo]);
    } catch (err: unknown) {
      this.walletNotice.set(this.walletMessage(err));
    }
  }

  private walletMessage(err: unknown): string {
    return err instanceof WalletError ? err.message : extractErrorMessage(err);
  }

  private load(): void {
    this.loading.set(true);
    this.approvalService.getApproval(this.approvalId).subscribe({
      next: approval => {
        this.approval.set(approval);
        this.loading.set(false);
        if (this.wallet.connected()) {
          void this.loadOnChainApprovers();
        }
      },
      error: (err: unknown) => {
        this.error.set(extractErrorMessage(err));
        this.loading.set(false);
      }
    });
  }
}
