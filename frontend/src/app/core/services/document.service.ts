import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ApprovalRequestDto,
  DocumentDto,
  DocumentVersionDto,
  VerificationResultDto
} from '../models/api-models';

@Injectable({ providedIn: 'root' })
export class DocumentService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/api/documents`;

  getDocuments(): Observable<DocumentDto[]> {
    return this.http.get<DocumentDto[]>(this.baseUrl);
  }

  getDocument(id: string): Observable<DocumentDto> {
    return this.http.get<DocumentDto>(`${this.baseUrl}/${id}`);
  }

  registerDocument(title: string, file: File): Observable<DocumentDto> {
    const form = new FormData();
    form.append('Title', title);
    form.append('File', file, file.name);
    return this.http.post<DocumentDto>(this.baseUrl, form);
  }

  getVersions(documentId: string): Observable<DocumentVersionDto[]> {
    return this.http.get<DocumentVersionDto[]>(`${this.baseUrl}/${documentId}/versions`);
  }

  getVersion(documentId: string, versionNumber: number): Observable<DocumentVersionDto> {
    return this.http.get<DocumentVersionDto>(
      `${this.baseUrl}/${documentId}/versions/${versionNumber}`
    );
  }

  uploadVersion(documentId: string, file: File): Observable<DocumentVersionDto> {
    const form = new FormData();
    form.append('File', file, file.name);
    return this.http.post<DocumentVersionDto>(`${this.baseUrl}/${documentId}/versions`, form);
  }

  revokeLatestVersion(documentId: string): Observable<DocumentVersionDto> {
    return this.http.post<DocumentVersionDto>(`${this.baseUrl}/${documentId}/versions/latest/revoke`, {});
  }

  verifyVersion(
    documentId: string,
    versionNumber: number,
    file: File
  ): Observable<VerificationResultDto> {
    const form = new FormData();
    form.append('File', file, file.name);
    return this.http.post<VerificationResultDto>(
      `${this.baseUrl}/${documentId}/versions/${versionNumber}/verify`,
      form
    );
  }

  getDocumentApprovals(documentId: string): Observable<ApprovalRequestDto[]> {
    return this.http.get<ApprovalRequestDto[]>(`${this.baseUrl}/${documentId}/approvals`);
  }
}
