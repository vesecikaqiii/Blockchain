import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, forkJoin, map, of, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ApprovalRequestDto,
  CreateApprovalRequestPayload,
  DocumentDto,
  SubmitDecisionPayload
} from '../models/api-models';
import { DocumentService } from './document.service';

export interface ApprovalListItem {
  approval: ApprovalRequestDto;
  documentTitle: string;
}

@Injectable({ providedIn: 'root' })
export class ApprovalService {
  private readonly http = inject(HttpClient);
  private readonly documents = inject(DocumentService);
  private readonly baseUrl = `${environment.apiBaseUrl}/api/approvals`;

  getApproval(approvalId: string): Observable<ApprovalRequestDto> {
    return this.http.get<ApprovalRequestDto>(`${this.baseUrl}/${approvalId}`);
  }

  submitDecision(
    approvalId: string,
    payload: SubmitDecisionPayload
  ): Observable<ApprovalRequestDto> {
    return this.http.post<ApprovalRequestDto>(`${this.baseUrl}/${approvalId}/decisions`, payload);
  }

  createApprovalRequest(
    documentId: string,
    versionNumber: number,
    payload: CreateApprovalRequestPayload
  ): Observable<ApprovalRequestDto> {
    return this.http.post<ApprovalRequestDto>(
      `${environment.apiBaseUrl}/api/documents/${documentId}/versions/${versionNumber}/approvals`,
      payload
    );
  }

  /**
   * The backend exposes approvals per document only, so the global list is
   * aggregated from GET /api/documents plus GET /api/documents/{id}/approvals.
   */
  getAllApprovals(): Observable<ApprovalListItem[]> {
    return this.documents.getDocuments().pipe(
      switchMap((documents: DocumentDto[]) => {
        if (documents.length === 0) {
          return of([] as ApprovalListItem[]);
        }

        return forkJoin(
          documents.map(document =>
            this.documents
              .getDocumentApprovals(document.id)
              .pipe(
                map(approvals =>
                  approvals.map(approval => ({ approval, documentTitle: document.title }))
                )
              )
          )
        ).pipe(map(groups => groups.flat()));
      }),
      map(items =>
        items.sort(
          (a, b) =>
            new Date(b.approval.createdAt).getTime() - new Date(a.approval.createdAt).getTime()
        )
      )
    );
  }
}
