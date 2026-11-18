import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { AlertComponent } from '../../shared/components/alert.component';
import { EmptyStateComponent } from '../../shared/components/empty-state.component';
import { LoadingIndicatorComponent } from '../../shared/components/loading-indicator.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge.component';
import { DocumentService } from '../../core/services/document.service';
import { ApprovalListItem, ApprovalService } from '../../core/services/approval.service';
import { ApprovalRequestStatus, DocumentDto } from '../../core/models/api-models';
import { approvalStatusLabel } from '../../shared/status-labels';
import { extractErrorMessage } from '../../core/interceptors/error.interceptor';

@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  imports: [
    DatePipe,
    RouterLink,
    AlertComponent,
    EmptyStateComponent,
    LoadingIndicatorComponent,
    StatusBadgeComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <h1>Dashboard</h1>
          <p>
            Live totals computed from <code>GET /api/documents</code> and
            <code>GET /api/documents/&#123;id&#125;/approvals</code>. Only values returned by the
            backend are shown.
          </p>
        </div>
        <a class="btn-primary" routerLink="/documents/register" style="text-decoration:none">
          Register document
        </a>
      </div>

      <app-alert type="error" [message]="error()"></app-alert>

      @if (loading()) {
        <app-loading-indicator message="Loading dashboard data…"></app-loading-indicator>
      } @else {
        <div class="grid grid-stats">
          <div class="card">
            <div class="stat-label">Registered documents</div>
            <div class="stat-value">{{ documents().length }}</div>
          </div>
          <div class="card">
            <div class="stat-label">Total versions</div>
            <div class="stat-value">{{ totalVersions() }}</div>
          </div>
          <div class="card">
            <div class="stat-label">Pending approvals</div>
            <div class="stat-value">{{ pendingCount() }}</div>
          </div>
          <div class="card">
            <div class="stat-label">Approved requests</div>
            <div class="stat-value">{{ approvedCount() }}</div>
          </div>
          <div class="card">
            <div class="stat-label">Rejected requests</div>
            <div class="stat-value">{{ rejectedCount() }}</div>
          </div>
        </div>

        <div class="grid grid-two">
          <section class="card">
            <h2>Recent documents</h2>
            @if (recentDocuments().length === 0) {
              <app-empty-state
                title="No documents yet"
                description="Register your first document to notarize its SHA-256 hash."
              ></app-empty-state>
            } @else {
              <ul class="list">
                @for (document of recentDocuments(); track document.id) {
                  <li>
                    <a [routerLink]="['/documents', document.id]">{{ document.title }}</a>
                    <small>
                      {{ document.versions.length }} version(s) ·
                      {{ document.createdAt | date: 'medium' }}
                    </small>
                  </li>
                }
              </ul>
            }
          </section>

          <section class="card">
            <h2>Recent approval activity</h2>
            @if (recentApprovals().length === 0) {
              <app-empty-state
                title="No approval requests"
                description="Create an approval request from a document version."
              ></app-empty-state>
            } @else {
              <ul class="list">
                @for (item of recentApprovals(); track item.approval.id) {
                  <li>
                    <a [routerLink]="['/approvals', item.approval.id]">
                      {{ item.documentTitle }} · v{{ item.approval.versionNumber }}
                    </a>
                    <small>
                      <app-status-badge
                        [label]="statusLabel(item.approval.status)"
                      ></app-status-badge>
                      {{ item.approval.createdAt | date: 'medium' }}
                    </small>
                  </li>
                }
              </ul>
            }
          </section>
        </div>
      }
    </div>
  `,
  styles: [
    `
      .list {
        list-style: none;
        margin: 0;
        padding: 0;
      }

      .list li {
        padding: 10px 0;
        border-bottom: 1px solid var(--color-border);
        display: flex;
        flex-direction: column;
        gap: 4px;
      }

      .list li:last-child {
        border-bottom: none;
      }

      small {
        color: var(--color-muted);
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }

      code {
        font-family: 'Cascadia Mono', Consolas, monospace;
      }
    `
  ]
})
export class DashboardPageComponent {
  private readonly documentService = inject(DocumentService);
  private readonly approvalService = inject(ApprovalService);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly documents = signal<DocumentDto[]>([]);
  protected readonly approvals = signal<ApprovalListItem[]>([]);

  constructor() {
    this.load();
  }

  protected statusLabel(status: ApprovalRequestStatus): string {
    return approvalStatusLabel(status);
  }

  protected totalVersions(): number {
    return this.documents().reduce((total, document) => total + document.versions.length, 0);
  }

  protected pendingCount(): number {
    return this.countByStatus(ApprovalRequestStatus.Pending);
  }

  protected approvedCount(): number {
    return this.countByStatus(ApprovalRequestStatus.Approved);
  }

  protected rejectedCount(): number {
    return this.countByStatus(ApprovalRequestStatus.Rejected);
  }

  protected recentDocuments(): DocumentDto[] {
    return [...this.documents()]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 5);
  }

  protected recentApprovals(): ApprovalListItem[] {
    return this.approvals().slice(0, 5);
  }

  private countByStatus(status: ApprovalRequestStatus): number {
    return this.approvals().filter(item => item.approval.status === status).length;
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(null);

    forkJoin({
      documents: this.documentService.getDocuments(),
      approvals: this.approvalService.getAllApprovals()
    }).subscribe({
      next: result => {
        this.documents.set(result.documents);
        this.approvals.set(result.approvals);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(extractErrorMessage(err));
        this.loading.set(false);
      }
    });
  }
}
