import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AlertComponent } from '../../shared/components/alert.component';
import { EmptyStateComponent } from '../../shared/components/empty-state.component';
import { LoadingIndicatorComponent } from '../../shared/components/loading-indicator.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge.component';
import { DocumentService } from '../../core/services/document.service';
import { DocumentDto, DocumentVersionDto } from '../../core/models/api-models';
import { versionStatusLabel } from '../../shared/status-labels';
import { extractErrorMessage } from '../../core/interceptors/error.interceptor';

@Component({
  selector: 'app-documents-page',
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
          <h1>Documents</h1>
          <p>All documents returned by <code>GET /api/documents</code>.</p>
        </div>
        <a class="btn-primary" routerLink="/documents/register" style="text-decoration:none">
          Register document
        </a>
      </div>

      <app-alert type="error" [message]="error()"></app-alert>

      <section class="card">
        <div class="filters">
          <div class="form-field">
            <label for="search">Search by title, owner or document id</label>
            <input
              id="search"
              type="search"
              [ngModel]="search()"
              (ngModelChange)="search.set($event)"
              placeholder="Search documents"
            />
          </div>
          <div class="form-field">
            <label for="statusFilter">Latest version status</label>
            <select
              id="statusFilter"
              [ngModel]="statusFilter()"
              (ngModelChange)="statusFilter.set($event)"
            >
              <option value="all">All statuses</option>
              <option value="1">Registered on-chain</option>
              <option value="0">Pending blockchain registration</option>
              <option value="2">Blockchain registration failed</option>
            </select>
          </div>
        </div>

        @if (loading()) {
          <app-loading-indicator message="Loading documents…"></app-loading-indicator>
        } @else if (filtered().length === 0) {
          <app-empty-state
            title="No documents match"
            description="Adjust the search or register a new document."
          ></app-empty-state>
        } @else {
          <div class="table-wrapper">
            <table>
              <caption class="visually-hidden">Registered documents</caption>
              <thead>
                <tr>
                  <th scope="col">Title</th>
                  <th scope="col">Owner</th>
                  <th scope="col">Created</th>
                  <th scope="col">Latest version</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (document of filtered(); track document.id) {
                  <tr>
                    <td>
                      <a [routerLink]="['/documents', document.id]">{{ document.title }}</a>
                      <div class="hash">{{ document.externalDocumentId }}</div>
                    </td>
                    <td>
                      {{ document.ownerId }}
                      <div class="hash">{{ document.ownerWalletAddress }}</div>
                    </td>
                    <td>{{ document.createdAt | date: 'medium' }}</td>
                    <td>
                      @if (latestVersion(document); as version) {
                        v{{ version.versionNumber }}
                        <div class="hash">{{ version.sha256Hash }}</div>
                      } @else {
                        <span class="hint">No versions</span>
                      }
                    </td>
                    <td>
                      @if (latestVersion(document); as version) {
                        <app-status-badge [label]="statusLabel(version)"></app-status-badge>
                      } @else {
                        <span class="hint">—</span>
                      }
                    </td>
                    <td>
                      <a [routerLink]="['/documents', document.id]">Details</a>
                    </td>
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
      .filters {
        display: grid;
        gap: 16px;
        grid-template-columns: 2fr 1fr;
      }

      @media (max-width: 640px) {
        .filters {
          grid-template-columns: 1fr;
        }
      }

      code {
        font-family: 'Cascadia Mono', Consolas, monospace;
      }
    `
  ]
})
export class DocumentsPageComponent {
  private readonly documentService = inject(DocumentService);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly documents = signal<DocumentDto[]>([]);
  protected readonly search = signal('');
  protected readonly statusFilter = signal<string>('all');

  constructor() {
    this.load();
  }

  protected latestVersion(document: DocumentDto): DocumentVersionDto | undefined {
    return [...document.versions].sort((a, b) => b.versionNumber - a.versionNumber)[0];
  }

  protected statusLabel(version: DocumentVersionDto): string {
    return versionStatusLabel(version.status);
  }

  protected filtered(): DocumentDto[] {
    const term = this.search().trim().toLowerCase();
    const status = this.statusFilter();

    return this.documents().filter(document => {
      const matchesTerm =
        term.length === 0 ||
        document.title.toLowerCase().includes(term) ||
        document.ownerId.toLowerCase().includes(term) ||
        document.ownerWalletAddress.toLowerCase().includes(term) ||
        document.externalDocumentId.toLowerCase().includes(term);

      if (!matchesTerm) {
        return false;
      }

      if (status === 'all') {
        return true;
      }

      const version = this.latestVersion(document);
      return version !== undefined && version.status === Number(status);
    });
  }

  private load(): void {
    this.loading.set(true);
    this.documentService.getDocuments().subscribe({
      next: documents => {
        this.documents.set(documents);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(extractErrorMessage(err));
        this.loading.set(false);
      }
    });
  }
}
