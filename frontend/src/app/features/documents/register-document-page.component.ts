import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AlertComponent } from '../../shared/components/alert.component';
import { LoadingIndicatorComponent } from '../../shared/components/loading-indicator.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge.component';
import { DocumentService } from '../../core/services/document.service';
import { DocumentDto } from '../../core/models/api-models';
import { versionStatusLabel } from '../../shared/status-labels';
import {
  ALLOWED_EXTENSIONS,
  formatFileSize,
  validateDocumentFile
} from '../../shared/file-validation';
import { extractErrorMessage } from '../../core/interceptors/error.interceptor';

@Component({
  selector: 'app-register-document-page',
  standalone: true,
  imports: [
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    AlertComponent,
    LoadingIndicatorComponent,
    StatusBadgeComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <h1>Register document</h1>
          <p>
            The file is uploaded to <code>POST /api/documents</code>. The backend stores the file
            off-chain, computes its SHA-256 hash and submits that hash to the blockchain.
          </p>
        </div>
      </div>

      <section class="card">
        <app-alert type="error" [message]="error()"></app-alert>

        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <div class="form-field">
            <label for="title">Document title</label>
            <input id="title" formControlName="title" required />
            @if (form.controls.title.touched && form.controls.title.invalid) {
              <span class="field-error">A title between 1 and 256 characters is required.</span>
            }
          </div>

          <div class="form-field">
            <label for="file">Document file</label>
            <input id="file" type="file" [accept]="accept" (change)="onFileSelected($event)" />
            <span class="hint">
              Allowed extensions: {{ accept }}. Maximum size 10 MB (backend limit).
            </span>
            @if (selectedFile(); as file) {
              <span class="hint">Selected: {{ file.name }} ({{ fileSize(file) }})</span>
            }
            @if (fileError()) {
              <span class="field-error">{{ fileError() }}</span>
            }
          </div>

          @if (submitting()) {
            <app-loading-indicator
              message="Uploading file and waiting for the backend to confirm…"
            ></app-loading-indicator>
          }

          <button type="submit" class="btn-primary" [disabled]="submitting()">
            Register document
          </button>
        </form>
      </section>

      @if (result(); as document) {
        <section class="card">
          <app-alert
            type="success"
            message="The backend confirmed the registration and returned the document below."
          ></app-alert>

          <h2>{{ document.title }}</h2>
          <dl class="definition-list">
            <dt>Document id</dt>
            <dd class="hash">{{ document.id }}</dd>

            <dt>External document id</dt>
            <dd class="hash">{{ document.externalDocumentId }}</dd>

            <dt>Owner</dt>
            <dd>{{ document.ownerId }} ({{ document.ownerWalletAddress }})</dd>

            <dt>Created</dt>
            <dd>{{ document.createdAt | date: 'medium' }}</dd>

            @for (version of document.versions; track version.id) {
              <dt>Version {{ version.versionNumber }} SHA-256</dt>
              <dd class="hash">{{ version.sha256Hash }}</dd>

              <dt>Version {{ version.versionNumber }} blockchain status</dt>
              <dd><app-status-badge [label]="statusLabel(version.status)"></app-status-badge></dd>
            }
          </dl>

          <p class="hint">
            The API response does not include the document registration transaction hash, so no
            transaction hash is displayed here. Blockchain status above reflects what the backend
            reported.
          </p>

          <div class="btn-row">
            <a class="btn-primary" [routerLink]="['/documents', document.id]" style="text-decoration:none">
              Open document
            </a>
          </div>
        </section>
      }
    </div>
  `,
  styles: [
    `
      code {
        font-family: 'Cascadia Mono', Consolas, monospace;
      }
    `
  ]
})
export class RegisterDocumentPageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly documentService = inject(DocumentService);

  protected readonly accept = ALLOWED_EXTENSIONS.join(',');
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly fileError = signal<string | null>(null);
  protected readonly selectedFile = signal<File | null>(null);
  protected readonly result = signal<DocumentDto | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(256)]]
  });

  protected statusLabel = versionStatusLabel;
  protected fileSize = (file: File) => formatFileSize(file.size);

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.selectedFile.set(file);
    this.fileError.set(file ? validateDocumentFile(file) : null);
  }

  submit(): void {
    this.error.set(null);
    this.result.set(null);

    const file = this.selectedFile();
    const fileProblem = validateDocumentFile(file);
    this.fileError.set(fileProblem);

    if (this.form.invalid || fileProblem || !file) {
      this.form.markAllAsTouched();
      return;
    }

    this.submitting.set(true);
    this.documentService.registerDocument(this.form.getRawValue().title, file).subscribe({
      next: document => {
        this.submitting.set(false);
        this.result.set(document);
        this.form.reset();
        this.selectedFile.set(null);
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        this.error.set(extractErrorMessage(err));
      }
    });
  }
}
