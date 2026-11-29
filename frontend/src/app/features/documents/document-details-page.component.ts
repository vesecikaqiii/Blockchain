import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { AlertComponent } from '../../shared/components/alert.component';
import { EmptyStateComponent } from '../../shared/components/empty-state.component';
import { LoadingIndicatorComponent } from '../../shared/components/loading-indicator.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge.component';
import { DocumentService } from '../../core/services/document.service';
import { ApprovalService } from '../../core/services/approval.service';
import { AuthService } from '../../core/services/auth.service';
import {
  ApprovalRequestDto,
  DocumentDto,
  DocumentVersionStatus,
  DocumentVersionDto,
  VerificationResultDto
} from '../../core/models/api-models';
import { approvalStatusLabel, versionStatusLabel } from '../../shared/status-labels';
import {
  ALLOWED_EXTENSIONS,
  formatFileSize,
  validateDocumentFile
} from '../../shared/file-validation';
import { extractErrorMessage } from '../../core/interceptors/error.interceptor';

@Component({
  selector: 'app-document-details-page',
  standalone: true,
  imports: [
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    AlertComponent,
    EmptyStateComponent,
    LoadingIndicatorComponent,
    StatusBadgeComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-alert type="error" [message]="error()"></app-alert>

      @if (loading()) {
        <app-loading-indicator message="Loading document…"></app-loading-indicator>
      } @else if (document(); as doc) {
        <div class="page-header">
          <div>
            <h1>{{ doc.title }}</h1>
            <p>
              Document contents are stored off-chain by the backend. Only the SHA-256 hash of each
              version and the approval records are submitted to the blockchain.
            </p>
          </div>
          <a class="btn-secondary" routerLink="/documents" style="text-decoration:none">
            Back to documents
          </a>
        </div>

        <section class="card">
          <h2>Metadata</h2>
          <dl class="definition-list">
            <dt>Document id</dt>
            <dd class="hash">{{ doc.id }}</dd>
            <dt>External document id</dt>
            <dd class="hash">{{ doc.externalDocumentId }}</dd>
            <dt>Owner</dt>
            <dd>{{ doc.ownerId }} ({{ doc.ownerWalletAddress }})</dd>
            <dt>Created</dt>
            <dd>{{ doc.createdAt | date: 'medium' }}</dd>
            <dt>Versions</dt>
            <dd>{{ versions().length }}</dd>
          </dl>
        </section>

        <section class="card">
          <h2>Version history</h2>
          @if (versions().length === 0) {
            <app-empty-state title="No versions" description=""></app-empty-state>
          } @else {
            <div class="table-wrapper">
              <table>
                <caption class="visually-hidden">Registered versions</caption>
                <thead>
                  <tr>
                    <th scope="col">Version</th>
                    <th scope="col">SHA-256</th>
                    <th scope="col">Previous version</th>
                    <th scope="col">File</th>
                    <th scope="col">Created</th>
                    <th scope="col">Blockchain status</th>
                  </tr>
                </thead>
                <tbody>
                  @for (version of versions(); track version.id) {
                    <tr>
                      <td>v{{ version.versionNumber }}</td>
                      <td class="hash">{{ version.sha256Hash }}</td>
                      <td>
                        {{ version.previousVersionNumber !== null ? 'v' + version.previousVersionNumber : 'Initial version' }}
                      </td>
                      <td>
                        {{ version.originalFileName }}
                        <div class="hint">{{ size(version.fileSizeBytes) }}</div>
                      </td>
                      <td>{{ version.createdAt | date: 'medium' }}</td>
                      <td>
                        <app-status-badge
                          [label]="versionStatus(version.status)"
                        ></app-status-badge>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <p class="hint">
              The version API response does not include a transaction hash, so none is shown.
              Transaction hashes are displayed for approval decisions where the backend returns
              them.
            </p>
          }
        </section>

        <div class="grid grid-two">
          <section class="card">
            <h2>Upload new version</h2>
            <app-alert type="error" [message]="uploadError()"></app-alert>
            <app-alert type="success" [message]="uploadSuccess()"></app-alert>
            <div class="form-field">
              <label for="versionFile">New version file</label>
              <input
                id="versionFile"
                type="file"
                [accept]="accept"
                (change)="onVersionFileSelected($event)"
              />
              <span class="hint">Allowed: {{ accept }} · max 10 MB.</span>
            </div>
            @if (uploading()) {
              <app-loading-indicator message="Uploading version…"></app-loading-indicator>
            }
            <button
              type="button"
              class="btn-primary"
              [disabled]="uploading() || !versionFile()"
              (click)="uploadVersion()"
            >
              Upload version
            </button>

            <hr />
            <h3>Revoke latest version</h3>
            <app-alert type="error" [message]="revokeError()"></app-alert>
            <app-alert type="success" [message]="revokeSuccess()"></app-alert>
            @if (latestVersion(); as latest) {
              <p class="hint">
                Latest version is v{{ latest.versionNumber }} ({{ versionStatus(latest.status) }}).
                Only the owner can revoke the latest version.
              </p>
            }
            <button
              type="button"
              class="btn-danger"
              [disabled]="revoking() || !canRevokeLatestVersion()"
              (click)="revokeLatestVersion()"
            >
              Revoke latest version
            </button>
          </section>

          <section class="card">
            <h2>Verify a file</h2>
            <app-alert type="error" [message]="verifyError()"></app-alert>
            <form [formGroup]="verifyForm" (ngSubmit)="verify()" novalidate>
              <div class="form-field">
                <label for="verifyVersion">Version number</label>
                <select id="verifyVersion" formControlName="versionNumber">
                  @for (version of versions(); track version.id) {
                    <option [value]="version.versionNumber">v{{ version.versionNumber }}</option>
                  }
                </select>
              </div>
              <div class="form-field">
                <label for="verifyFile">File to verify</label>
                <input
                  id="verifyFile"
                  type="file"
                  [accept]="accept"
                  (change)="onVerifyFileSelected($event)"
                />
              </div>
              @if (verifying()) {
                <app-loading-indicator message="Verifying file…"></app-loading-indicator>
              }
              <button
                type="submit"
                class="btn-primary"
                [disabled]="verifying() || !verifyFile() || versions().length === 0"
              >
                Verify file
              </button>
            </form>

            @if (verification(); as result) {
              <div class="verify-result">
                <app-alert
                  [type]="result.matchesDatabase ? 'success' : 'error'"
                  [message]="
                    result.matchesDatabase
                      ? 'The uploaded file matches the registered SHA-256 hash for version ' +
                        result.versionNumber +
                        '.'
                      : 'The uploaded file does NOT match the registered hash for version ' +
                        result.versionNumber +
                        '.'
                  "
                ></app-alert>
                <dl class="definition-list">
                  <dt>Computed hash</dt>
                  <dd class="hash">{{ result.computedHash }}</dd>
                  <dt>Registered hash</dt>
                  <dd class="hash">{{ result.registeredHash }}</dd>
                  <dt>Matches database</dt>
                  <dd>{{ result.matchesDatabase ? 'Yes' : 'No' }}</dd>
                  <dt>Matches blockchain</dt>
                  <dd>{{ result.matchesBlockchain ? 'Yes' : 'No' }}</dd>
                </dl>
              </div>
            }
          </section>
        </div>

        <section class="card">
          <h2>Create approval request</h2>
          <app-alert type="error" [message]="approvalError()"></app-alert>
          <app-alert type="success" [message]="approvalSuccess()"></app-alert>
          <form [formGroup]="approvalForm" (ngSubmit)="createApproval()" novalidate>
            <div class="grid grid-two">
              <div class="form-field">
                <label for="approvalVersion">Version</label>
                <select id="approvalVersion" formControlName="versionNumber">
                  @for (version of versions(); track version.id) {
                    <option [value]="version.versionNumber">v{{ version.versionNumber }}</option>
                  }
                </select>
              </div>
              <div class="form-field">
                <label for="approverOne">Approver one wallet address</label>
                <input id="approverOne" formControlName="approverOne" placeholder="0x..." />
                @if (approvalForm.controls.approverOne.touched && approvalForm.controls.approverOne.invalid) {
                  <span class="field-error">Enter a valid 0x address.</span>
                }
              </div>
              <div class="form-field">
                <label for="approverTwo">Approver two wallet address</label>
                <input id="approverTwo" formControlName="approverTwo" placeholder="0x..." />
                @if (approvalForm.controls.approverTwo.touched && approvalForm.controls.approverTwo.invalid) {
                  <span class="field-error">Enter a valid 0x address.</span>
                }
              </div>
            </div>
            @if (creatingApproval()) {
              <app-loading-indicator message="Creating approval request…"></app-loading-indicator>
            }
            <button
              type="submit"
              class="btn-primary"
              [disabled]="creatingApproval() || versions().length === 0"
            >
              Create approval request
            </button>
          </form>
        </section>

        <section class="card">
          <h2>Approval requests for this document</h2>
          @if (approvals().length === 0) {
            <app-empty-state
              title="No approval requests"
              description="Create one above to start the two-approver workflow."
            ></app-empty-state>
          } @else {
            <div class="table-wrapper">
              <table>
                <caption class="visually-hidden">Approval requests</caption>
                <thead>
                  <tr>
                    <th scope="col">Version</th>
                    <th scope="col">Status</th>
                    <th scope="col">Created</th>
                    <th scope="col">Approvers</th>
                    <th scope="col"></th>
                  </tr>
                </thead>
                <tbody>
                  @for (approval of approvals(); track approval.id) {
                    <tr>
                      <td>v{{ approval.versionNumber }}</td>
                      <td>
                        <app-status-badge
                          [label]="approvalStatus(approval.status)"
                        ></app-status-badge>
                      </td>
                      <td>{{ approval.createdAt | date: 'medium' }}</td>
                      <td>
                        @for (decision of approval.decisions; track decision.approverWalletAddress) {
                          <div class="hash">{{ decision.approverWalletAddress }}</div>
                        }
                      </td>
                      <td><a [routerLink]="['/approvals', approval.id]">Open</a></td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>
      }
    </div>
  `,
  styles: [
    `
      .verify-result {
        margin-top: 16px;
      }
    `
  ]
})
export class DocumentDetailsPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly documentService = inject(DocumentService);
  private readonly approvalService = inject(ApprovalService);
  private readonly auth = inject(AuthService);

  private readonly documentId = this.route.snapshot.paramMap.get('id') ?? '';

  protected readonly accept = ALLOWED_EXTENSIONS.join(',');
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly document = signal<DocumentDto | null>(null);
  protected readonly versions = signal<DocumentVersionDto[]>([]);
  protected readonly approvals = signal<ApprovalRequestDto[]>([]);

  protected readonly versionFile = signal<File | null>(null);
  protected readonly uploading = signal(false);
  protected readonly uploadError = signal<string | null>(null);
  protected readonly uploadSuccess = signal<string | null>(null);

  protected readonly verifyFile = signal<File | null>(null);
  protected readonly verifying = signal(false);
  protected readonly verifyError = signal<string | null>(null);
  protected readonly verification = signal<VerificationResultDto | null>(null);

  protected readonly creatingApproval = signal(false);
  protected readonly approvalError = signal<string | null>(null);
  protected readonly approvalSuccess = signal<string | null>(null);
  protected readonly revoking = signal(false);
  protected readonly revokeError = signal<string | null>(null);
  protected readonly revokeSuccess = signal<string | null>(null);

  protected readonly verifyForm = this.fb.nonNullable.group({
    versionNumber: [1, [Validators.required]]
  });

  protected readonly approvalForm = this.fb.nonNullable.group({
    versionNumber: [1, [Validators.required]],
    approverOne: ['', [Validators.required, Validators.pattern(/^0x[a-fA-F0-9]{40}$/)]],
    approverTwo: ['', [Validators.required, Validators.pattern(/^0x[a-fA-F0-9]{40}$/)]]
  });

  protected readonly versionStatus = versionStatusLabel;
  protected readonly approvalStatus = approvalStatusLabel;
  protected readonly size = formatFileSize;

  constructor() {
    this.load();
  }

  onVersionFileSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    this.versionFile.set(file);
    this.uploadError.set(file ? validateDocumentFile(file) : null);
    this.uploadSuccess.set(null);
  }

  onVerifyFileSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    this.verifyFile.set(file);
    this.verifyError.set(file ? validateDocumentFile(file) : null);
    this.verification.set(null);
  }

  uploadVersion(): void {
    const file = this.versionFile();
    const problem = validateDocumentFile(file);
    this.uploadError.set(problem);
    if (problem || !file) {
      return;
    }

    this.uploading.set(true);
    this.uploadSuccess.set(null);
    this.revokeSuccess.set(null);
    this.documentService.uploadVersion(this.documentId, file).subscribe({
      next: version => {
        this.uploading.set(false);
        this.uploadSuccess.set(
          `The backend registered version ${version.versionNumber} with hash ${version.sha256Hash}.`
        );
        this.versionFile.set(null);
        this.load();
      },
      error: (err: unknown) => {
        this.uploading.set(false);
        this.uploadError.set(extractErrorMessage(err));
      }
    });
  }

  latestVersion(): DocumentVersionDto | null {
    const all = this.versions();
    return all.length > 0 ? all[all.length - 1] : null;
  }

  canRevokeLatestVersion(): boolean {
    const doc = this.document();
    const latest = this.latestVersion();
    const currentUserId = this.auth.currentUser()?.userId;

    return (
      doc !== null &&
      latest !== null &&
      currentUserId === doc.ownerId &&
      latest.status === DocumentVersionStatus.RegisteredOnChain
    );
  }

  revokeLatestVersion(): void {
    this.revokeError.set(null);
    this.revokeSuccess.set(null);

    if (!this.canRevokeLatestVersion()) {
      this.revokeError.set('Only the owner can revoke the latest registered on-chain version.');
      return;
    }

    this.revoking.set(true);
    this.documentService.revokeLatestVersion(this.documentId).subscribe({
      next: version => {
        this.revoking.set(false);
        this.revokeSuccess.set(`Version ${version.versionNumber} was revoked successfully.`);
        this.load();
      },
      error: (err: unknown) => {
        this.revoking.set(false);
        this.revokeError.set(extractErrorMessage(err));
      }
    });
  }

  verify(): void {
    const file = this.verifyFile();
    const problem = validateDocumentFile(file);
    this.verifyError.set(problem);
    if (problem || !file) {
      return;
    }

    this.verifying.set(true);
    this.verification.set(null);
    this.documentService
      .verifyVersion(this.documentId, Number(this.verifyForm.getRawValue().versionNumber), file)
      .subscribe({
        next: result => {
          this.verifying.set(false);
          this.verification.set(result);
        },
        error: (err: unknown) => {
          this.verifying.set(false);
          this.verifyError.set(extractErrorMessage(err));
        }
      });
  }

  createApproval(): void {
    this.approvalError.set(null);
    this.approvalSuccess.set(null);

    if (this.approvalForm.invalid) {
      this.approvalForm.markAllAsTouched();
      return;
    }

    const value = this.approvalForm.getRawValue();
    this.creatingApproval.set(true);
    this.approvalService
      .createApprovalRequest(this.documentId, Number(value.versionNumber), {
        approverOne: value.approverOne,
        approverTwo: value.approverTwo
      })
      .subscribe({
        next: approval => {
          this.creatingApproval.set(false);
          this.approvalSuccess.set(`Approval request ${approval.id} created.`);
          this.load();
        },
        error: (err: unknown) => {
          this.creatingApproval.set(false);
          this.approvalError.set(extractErrorMessage(err));
        }
      });
  }

  private load(): void {
    this.loading.set(true);
    forkJoin({
      document: this.documentService.getDocument(this.documentId),
      versions: this.documentService.getVersions(this.documentId),
      approvals: this.documentService.getDocumentApprovals(this.documentId)
    }).subscribe({
      next: result => {
        this.document.set(result.document);
        const sorted = [...result.versions].sort((a, b) => a.versionNumber - b.versionNumber);
        this.versions.set(sorted);
        this.approvals.set(result.approvals);
        this.loading.set(false);

        const latest = sorted[sorted.length - 1];
        if (latest) {
          this.verifyForm.patchValue({ versionNumber: latest.versionNumber });
          this.approvalForm.patchValue({ versionNumber: latest.versionNumber });
        }
      },
      error: (err: unknown) => {
        this.error.set(extractErrorMessage(err));
        this.loading.set(false);
      }
    });
  }
}
