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
    <div class="page dashboard-page">
      <section class="dashboard-hero">
        <div class="hero-copy">
          <span class="eyebrow"><span class="live-dot"></span> YOUR TRUST WORKSPACE</span>
          <h1>Trust in every<br /><em>version.</em></h1>
          <p>Keep important documents, verified records and approvals moving in one clear place.</p>
          <a class="hero-action" routerLink="/documents/register">
            <span>Register a document</span>
            <span aria-hidden="true">&#8594;</span>
          </a>
        </div>
        <div class="hero-art" aria-hidden="true">
          <div class="orbit orbit-outer"></div>
          <div class="orbit orbit-inner"></div>
          <div class="hero-seal">
            <svg viewBox="0 0 72 72" fill="none">
              <path d="M36 8 57 15.5v17c0 13-8.6 23-21 29-12.4-6-21-16-21-29v-17L36 8Z" stroke="currentColor" stroke-width="2.2" />
              <path d="m26 35 7 7 14-15" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </div>
          <span class="art-caption">VERIFIED<br />BY DESIGN</span>
        </div>
      </section>

      <app-alert type="error" [message]="error()"></app-alert>

      @if (loading()) {
        <app-loading-indicator message="Loading your workspace…"></app-loading-indicator>
      } @else {
        <div class="grid grid-stats">
          <div class="card stat-card stat-documents">
            <span class="stat-index">01 / LIBRARY</span>
            <div class="stat-value">{{ documents().length }}</div>
            <div class="stat-label">Registered documents</div>
          </div>
          <div class="card stat-card stat-versions">
            <span class="stat-index">02 / HISTORY</span>
            <div class="stat-value">{{ totalVersions() }}</div>
            <div class="stat-label">Total versions</div>
          </div>
          <div class="card stat-card stat-pending">
            <span class="stat-index">03 / IN REVIEW</span>
            <div class="stat-value">{{ pendingCount() }}</div>
            <div class="stat-label">Pending approvals</div>
          </div>
          <div class="card stat-card stat-approved">
            <span class="stat-index">04 / COMPLETE</span>
            <div class="stat-value">{{ approvedCount() }}</div>
            <div class="stat-label">Approved requests</div>
          </div>
          <div class="card stat-card stat-rejected">
            <span class="stat-index">05 / DECLINED</span>
            <div class="stat-value">{{ rejectedCount() }}</div>
            <div class="stat-label">Rejected requests</div>
          </div>
        </div>

        <div class="grid grid-two activity-grid">
          <section class="card activity-card">
            <div class="section-heading">
              <div><span class="section-kicker">YOUR LIBRARY</span><h2>Recent documents</h2></div>
              <a routerLink="/documents" aria-label="View all documents">View all <span aria-hidden="true">&#8599;</span></a>
            </div>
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

          <section class="card activity-card">
            <div class="section-heading">
              <div><span class="section-kicker">DECISIONS & REVIEWS</span><h2>Approval activity</h2></div>
              <a routerLink="/approvals" aria-label="View all approvals">View all <span aria-hidden="true">&#8599;</span></a>
            </div>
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
      .dashboard-page {
        gap: 22px;
      }

      .dashboard-hero {
        position: relative;
        display: flex;
        min-height: 292px;
        overflow: hidden;
        align-items: center;
        justify-content: space-between;
        padding: 42px 54px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 26px;
        color: #fff;
        background:
          radial-gradient(ellipse at 78% 44%, rgba(91, 157, 125, 0.28), transparent 30%),
          linear-gradient(112deg, #17372d 0%, #204a3b 54%, #285a45 100%);
        box-shadow: 0 20px 46px rgba(27, 61, 46, 0.16);
      }

      .dashboard-hero::before,
      .dashboard-hero::after {
        position: absolute;
        width: 420px;
        height: 420px;
        border: 1px solid rgba(227, 243, 232, 0.08);
        border-radius: 50%;
        content: '';
        pointer-events: none;
      }

      .dashboard-hero::before {
        top: -280px;
        left: 38%;
      }

      .dashboard-hero::after {
        right: -170px;
        bottom: -315px;
      }

      .hero-copy {
        position: relative;
        z-index: 1;
        max-width: 540px;
      }

      .eyebrow,
      .section-kicker {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        color: #b9d8c5;
        font-size: 0.68rem;
        font-weight: 700;
        letter-spacing: 0.14em;
      }

      .live-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #9ce0ad;
        box-shadow: 0 0 0 4px rgba(156, 224, 173, 0.12);
      }

      .hero-copy h1 {
        margin: 17px 0 12px;
        font-size: clamp(2.5rem, 5vw, 3.65rem);
        font-weight: 600;
        letter-spacing: -0.065em;
        line-height: 0.99;
      }

      .hero-copy h1 em {
        color: #a8d7b5;
        font-family: Georgia, 'Times New Roman', serif;
        font-weight: 400;
      }

      .hero-copy p {
        max-width: 420px;
        margin: 0;
        color: rgba(240, 248, 242, 0.76);
        font-size: 0.97rem;
      }

      .hero-action {
        display: inline-flex;
        align-items: center;
        gap: 20px;
        margin-top: 25px;
        padding: 11px 15px;
        border: 1px solid rgba(255, 255, 255, 0.18);
        border-radius: 12px;
        background: rgba(255, 255, 255, 0.1);
        color: #fff;
        font-size: 0.86rem;
        font-weight: 650;
        text-decoration: none;
        transition: background-color 160ms ease, transform 160ms ease;
      }

      .hero-action:hover {
        transform: translateY(-1px);
        background: rgba(255, 255, 255, 0.17);
      }

      .hero-action span:last-child {
        color: #b9e2c4;
        font-size: 1.15rem;
      }

      .hero-art {
        position: relative;
        display: grid;
        width: 250px;
        height: 220px;
        flex: 0 0 250px;
        place-items: center;
        margin-right: 28px;
      }

      .orbit {
        position: absolute;
        border: 1px solid rgba(219, 242, 224, 0.2);
        border-radius: 50%;
      }

      .orbit-outer {
        width: 205px;
        height: 205px;
      }

      .orbit-inner {
        width: 151px;
        height: 151px;
        border-style: dashed;
        border-color: rgba(219, 242, 224, 0.25);
      }

      .hero-seal {
        display: grid;
        width: 105px;
        height: 105px;
        place-items: center;
        border: 1px solid rgba(230, 248, 235, 0.38);
        border-radius: 32px;
        background: linear-gradient(145deg, rgba(197, 232, 204, 0.2), rgba(142, 194, 157, 0.06));
        color: #c3e8cc;
        box-shadow: 0 16px 40px rgba(8, 29, 21, 0.18), inset 0 1px rgba(255, 255, 255, 0.15);
        transform: rotate(-8deg);
      }

      .hero-seal svg {
        width: 67px;
        height: 67px;
      }

      .art-caption {
        position: absolute;
        right: -9px;
        bottom: 8px;
        color: rgba(226, 242, 230, 0.65);
        font-size: 0.55rem;
        font-weight: 700;
        letter-spacing: 0.14em;
        line-height: 1.5;
      }

      .stat-card {
        position: relative;
        min-height: 152px;
        overflow: hidden;
        padding: 18px 20px 20px;
        border-radius: 17px;
        transition: transform 170ms ease, box-shadow 170ms ease;
      }

      .stat-card:hover {
        transform: translateY(-3px);
        box-shadow: 0 10px 26px rgba(27, 48, 37, 0.09);
      }

      .stat-card::before {
        position: absolute;
        top: 0;
        right: 0;
        left: 0;
        height: 3px;
        background: var(--stat-accent, #438568);
        content: '';
      }

      .stat-index {
        display: block;
        margin-bottom: 17px;
        color: var(--stat-accent, var(--color-accent));
        font-size: 0.61rem;
        font-weight: 700;
        letter-spacing: 0.12em;
      }

      .stat-value {
        margin-bottom: 5px;
      }

      .stat-label {
        font-size: 0.72rem;
        letter-spacing: 0.025em;
        text-transform: none;
      }

      .stat-documents { --stat-accent: #438568; }
      .stat-versions { --stat-accent: #708b74; }
      .stat-pending { --stat-accent: #c08b3d; }
      .stat-approved { --stat-accent: #398161; }
      .stat-rejected { --stat-accent: #bf6d62; }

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
