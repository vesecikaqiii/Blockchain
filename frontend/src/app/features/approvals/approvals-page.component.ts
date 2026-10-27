import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AlertComponent } from '../../shared/components/alert.component';
import { EmptyStateComponent } from '../../shared/components/empty-state.component';
import { LoadingIndicatorComponent } from '../../shared/components/loading-indicator.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge.component';
import { ApprovalListItem, ApprovalService } from '../../core/services/approval.service';
import { ApprovalRequestStatus } from '../../core/models/api-models';
import { approvalStatusLabel, decisionStatusLabel } from '../../shared/status-labels';
import { extractErrorMessage } from '../../core/interceptors/error.interceptor';

@Component({
  selector: 'app-approvals-page',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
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
          <h1>Approval workflow</h1>
          <p>
            The backend exposes approvals per document, so this list aggregates
            <code>GET /api/documents</code> with
            <code>GET /api/documents/&#123;id&#125;/approvals</code>. Create new requests from a
            document's details page.
          </p>
        </div>
      </div>

      <app-alert type="error" [message]="error()"></app-alert>

      <section class="card">
        <div class="form-field">
          <label for="statusFilter">Filter by status</label>
          <select
            id="statusFilter"
            [ngModel]="statusFilter()"
            (ngModelChange)="statusFilter.set($event)"
          >
            <option value="all">All</option>
            <option value="0">Pending</option>
            <option value="1">Approved</option>
            <option value="2">Rejected</option>
          </select>
        </div>

        @if (loading()) {
          <app-loading-indicator message="Loading approval requests…"></app-loading-indicator>
        } @else if (filtered().length === 0) {
          <app-empty-state
            title="No approval requests"
            description="Open a document and create an approval request for a specific version."
          ></app-empty-state>
        } @else {
          <div class="table-wrapper">
            <table>
              <caption class="visually-hidden">Approval requests</caption>
              <thead>
                <tr>
                  <th scope="col">Document</th>
                  <th scope="col">Version</th>
                  <th scope="col">Approvers and decisions</th>
                  <th scope="col">Created</th>
                  <th scope="col">Status</th>
                  <th scope="col"></th>
                </tr>
              </thead>
              <tbody>
                @for (item of filtered(); track item.approval.id) {
                  <tr>
                    <td>
                      <a [routerLink]="['/documents', item.approval.documentId]">
                        {{ item.documentTitle }}
                      </a>
                      <div class="hash">{{ item.approval.documentId }}</div>
                    </td>
                    <td>v{{ item.approval.versionNumber }}</td>
                    <td>
                      @for (decision of item.approval.decisions; track decision.approverWalletAddress) {
                        <div class="decision">
                          <span class="hash">{{ decision.approverWalletAddress }}</span>
                          <app-status-badge
                            [label]="decisionLabel(decision.status)"
                          ></app-status-badge>
                          @if (decision.decidedAt) {
                            <small>{{ decision.decidedAt | date: 'short' }}</small>
                          }
                        </div>
                      }
                    </td>
                    <td>{{ item.approval.createdAt | date: 'medium' }}</td>
                    <td>
                      <app-status-badge
                        [label]="statusLabel(item.approval.status)"
                      ></app-status-badge>
                    </td>
                    <td><a [routerLink]="['/approvals', item.approval.id]">Open</a></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
    </div>
  `,
  styles: [
    `
      .decision {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        margin-bottom: 6px;
      }

      code {
        font-family: 'Cascadia Mono', Consolas, monospace;
      }
    `
  ]
})
export class ApprovalsPageComponent {
  private readonly approvalService = inject(ApprovalService);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly items = signal<ApprovalListItem[]>([]);
  protected readonly statusFilter = signal<string>('all');

  protected readonly statusLabel = approvalStatusLabel;
  protected readonly decisionLabel = decisionStatusLabel;

  constructor() {
    this.approvalService.getAllApprovals().subscribe({
      next: items => {
        this.items.set(items);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(extractErrorMessage(err));
        this.loading.set(false);
      }
    });
  }

  protected filtered(): ApprovalListItem[] {
    const status = this.statusFilter();
    if (status === 'all') {
      return this.items();
    }
    return this.items().filter(
      item => item.approval.status === (Number(status) as ApprovalRequestStatus)
    );
  }
}
